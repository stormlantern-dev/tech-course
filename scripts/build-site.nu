#!/usr/bin/env nu
# Assemble a track's static site in dist/<track>/: the page, the vendored
# unkernel and ghostty-web files from node_modules (and Monaco for the IDE
# layout), the track's lessons for the page, and its image.
#
#   nu scripts/build-site.nu                 # every track (needs build/<track>.erofs)
#   nu scripts/build-site.nu --track go      # one track
#   nu scripts/build-site.nu --track nushell --site-url https://blog.stormlantern.nl/lessons/nushell/
#
# --site-url (or $env.SITE_URL) is where the site will be served; with
# --site-url-from-track, each track's own (track.nuon, site.url). Link
# previews need absolute URLs (og:image, og:url), so the Open Graph and
# Twitter tags are only added then; everything else in the site stays
# relative and works under any path. The blog's GoatCounter loader is also
# only added then, so local builds and test runs are never counted.

# The blog's GoatCounter (src/components/Analytics.astro in
# stormlantern-dev/blog): the course is counted like any other page there.
const GOATCOUNTER_ENDPOINT = "https://stormlantern-blog.goatcounter.com/count"

# The page-view counter, as the blog loads it: count.js is not even
# requested when the browser sends Do Not Track or Global Privacy Control.
# The path is the page's path without the query, so a reload with ?r=, or
# ?sw=0 and ?distro=, is not a page of its own. Not on the redirect that
# adds the trailing slash (index.html), or that visit would count twice.
def analytics [] {
    r#'  <script>
    // Page views, with the blog's GoatCounter (privacy page on the blog).
    if ((location.pathname.endsWith("/") || location.pathname.endsWith(".html"))
        && !(navigator.doNotTrack === "1" || navigator.globalPrivacyControl === true)) {
      window.goatcounter = { path: () => location.pathname };
      const s = document.createElement("script");
      s.async = true;
      s.src = "https://gc.zgo.at/count.js";
      s.dataset.goatcounter = "ENDPOINT";
      document.head.appendChild(s);
    }
  </script>'# | str replace "ENDPOINT" $GOATCOUNTER_ENDPOINT
}

# Replace the HTML comment that starts with `marker` (e.g. "social-meta:")
# by `content`; fail if it is not there.
def replace-marker [html: path, marker: string, content: string] {
    let text = (open --raw $html)
    let open_tag = $"  <!-- ($marker)"
    if not ($text | str contains $open_tag) { error make { msg: $"web/index.html has no ($marker) marker" } }
    let start = ($text | str index-of $open_tag)
    let end = ($text | str substring $start.. | str index-of "-->") + $start + 3
    $"($text | str substring ..<$start)($content)($text | str substring $end..)" | save --raw --force $html
}

def esc-html [] { $in | str replace --all "&" "&amp;" | str replace --all '"' "&quot;" | str replace --all "<" "&lt;" }

# The link preview tags, for a site served at `url` (ending in "/").
def social-meta [url: string, site: record] {
    let esc = {|s| $s | esc-html }
    let title = $site.og_title
    let desc = $site.og_description
    let alt = $site.og_alt
    let image = $"($url)og-image.jpg"
    let image_tags = if $site.og_image == null { [] } else { [
        $'<meta property="og:image" content="(do $esc $image)">'
        $'<meta property="og:image:type" content="image/jpeg">'
        $'<meta property="og:image:width" content="1200">'
        $'<meta property="og:image:height" content="630">'
        $'<meta property="og:image:alt" content="(do $esc $alt)">'
        $'<meta name="twitter:image" content="(do $esc $image)">'
        $'<meta name="twitter:image:alt" content="(do $esc $alt)">'
    ] }
    [
        $'<meta property="og:type" content="website">'
        $'<meta property="og:site_name" content="Stormlantern">'
        $'<meta property="og:title" content="(do $esc $title)">'
        $'<meta property="og:description" content="(do $esc $desc)">'
        $'<meta property="og:url" content="(do $esc $url)">'
        $'<meta name="twitter:card" content="(if $site.og_image == null { "summary" } else { "summary_large_image" })">'
        $'<meta name="twitter:title" content="(do $esc $title)">'
        $'<meta name="twitter:description" content="(do $esc $desc)">'
    ] | append $image_tags | each {|t| $"  ($t)" } | str join "\n"
}

# The first 12 hex digits of a hash over a directory's files (relative path
# and content), so the name changes exactly when a file in it changes.
def dir-hash [dir: path] {
    glob ($dir | path join "**" "*") --no-dir
    | sort
    | each {|f| $"($f | path relative-to $dir)\n(open --raw $f | hash sha256)\n" }
    | str join
    | hash sha256
    | str substring 0..11
}

# Replace `from` by `to` in a text file; fail if `from` is not there.
def replace-in [file: path, from: string, to: string] {
    let text = (open --raw $file)
    if not ($text | str contains $from) { error make { msg: $"($file): no ($from)" } }
    $text | str replace --all $from $to | save --raw --force $file
}

# Every file the page loads, apart from index.html itself, gets a name that
# changes with its content: one directory per component, named
# <name>-<hash>, so the files inside keep their relative imports (unkernel
# finds its wasm and chunks next to its own module). index.html names
# exactly one such set, so a browser that mixes a cached index.html, cached
# files and new files after a deploy cannot load parts of two builds
# (NOTES.md, "Deploys and cached files").
def main [
    --track: string            # one track (default: all of tracks/*)
    --with-alpine              # also ship unkernel's stock Alpine image (spike)
    --site-url: string         # where the site is served (one track)
    --site-url-from-track      # each track's site.url from track.nuon
    --out: path                # default dist/<track>
    --image: path              # default build/<track>.erofs
] {
    let root = ($env.FILE_PWD | path dirname)
    cd $root
    if not ("node_modules/unkernel" | path exists) { npm ci }
    let tracks = if $track != null { [$track] } else {
        ls tracks | where type == dir | get name | path basename | where {|t| $"tracks/($t)/track.nuon" | path exists } | sort
    }
    if ($tracks | length) > 1 and ($out != null or $image != null or $site_url != null) {
        error make { msg: "--out, --image and --site-url need --track" }
    }
    for t in $tracks {
        let cfg = (open $"tracks/($t)/track.nuon")
        let url = if $site_url_from_track { $cfg.site.url } else { $site_url | default ($env.SITE_URL? | default "") }
        (build-track $root $cfg ($out | default $"dist/($t)") ($image | default $"build/($t).erofs") $url $with_alpine)
    }
}

# Every lesson of an IDE track, for the page's lesson pane: id, title,
# files, how to run it, and the Markdown text.
def lessons-json [dir: path] {
    ls $dir | where type == dir | get name | sort | each {|d|
        let slug = ($d | path basename)
        let meta = (open ($d | path join lesson.nuon))
        {
            id: ($slug | split row "-" | first | into int)
            slug: $slug
            title: $meta.title
            files: $meta.files
            run: ($meta.run? | default (if $meta.check.kind == "tests" { "go test" } else { "go run ." }))
            markdown: (open --raw ($d | path join lesson.md))
        }
    } | to json --raw
}

def build-track [root: path, track: record, out: path, image: path, url: string, with_alpine: bool] {
    let out = ($out | path expand)
    let stage = $"($out).stage"
    rm -rf $out $stage
    mkdir $out $stage

    # Stage each component under its plain name.
    mkdir $"($stage)/unkernel/_chunks" $"($stage)/ghostty-web" $"($stage)/app" $"($out)/vendor" $"($out)/distros"
    # unkernel: the browser entry, its chunks and the kernel. The GL and
    # Vulkan renderers (virgl.*, kwvk-naga.wasm) are left out: they load only
    # when a guest program uses GL or Vulkan, which the course never does.
    let uk = "node_modules/unkernel"
    cp $"($uk)/dist/web.mjs" $"($uk)/dist/unkernel.wasm" $"($stage)/unkernel/"
    cp ...(glob $"($uk)/dist/_chunks/*.mjs") $"($stage)/unkernel/_chunks/"
    cp $"($uk)/LICENSE" $"($uk)/LICENSE-MIT" $"($uk)/THIRD-PARTY.md" $"($stage)/unkernel/"
    let gw = "node_modules/ghostty-web"
    cp $"($gw)/dist/ghostty-web.js" $"($gw)/dist/ghostty-vt.wasm" $"($gw)/LICENSE" $"($stage)/ghostty-web/"
    # ghostty-web.js imports this Node fallback; it must exist to resolve.
    cp $"($gw)/dist/__vite-browser-external-2447137e.js" $"($stage)/ghostty-web/"
    cp -r web/fonts $"($stage)/fonts"
    let ide = ($track.layout == "ide")
    if $ide {
        # Monaco's AMD build (no bundler needed), without the TypeScript,
        # CSS, HTML and JSON language services the course never uses. The
        # editor's worker gets a fixed name for ide.js.
        let mon = "node_modules/monaco-editor"
        mkdir $"($stage)/monaco"
        cp -r $"($mon)/min/vs" $"($stage)/monaco/"
        rm -f ...(glob $"($stage)/monaco/vs/{ts,css,html,json}*.worker*.js") ...(glob $"($stage)/monaco/vs/assets/{ts,css,html,json}.worker*.js") ...(glob $"($stage)/monaco/vs/{ts,css,html,json}Mode-*.js")
        cp ...(glob $"($stage)/monaco/vs/assets/editor.worker-*.js") $"($stage)/monaco/vs/assets/editor.worker.js"
        # The whole editor (suggestions, parameter hints, hover, find, ...)
        # is what vs/editor/editor.main loads apart from the language
        # services' workers removed above: its "index-<hash>" module. ("vs/
        # editor" alone is the API without those features.) A module with a
        # fixed name, vs/course-editor, points ide.js at it.
        let main = (open --raw $"($stage)/monaco/vs/editor/editor.main.js")
        let index = ($main | parse --regex '"\.\./(?<m>index-[A-Za-z0-9_-]+)"' | get m | first)
        'define("vs/course-editor",["./INDEX"],function(m){return m.monaco});' | str replace INDEX $index | save --raw --force $"($stage)/monaco/vs/course-editor.js"
        cp $"($mon)/LICENSE" $"($mon)/ThirdPartyNotices.txt" $"($stage)/monaco/"
    }

    # Name them by content. The fonts first: style.css refers to them.
    let fonts = $"fonts-(dir-hash $"($stage)/fonts")"
    mv $"($stage)/fonts" $"($out)/($fonts)"
    cp web/main.js web/ide.js web/lsp.js web/style.css $"($stage)/app/"
    if $ide { lessons-json $"tracks/($track.id)/lessons" | save --raw $"($stage)/app/lessons.json" }
    replace-in $"($stage)/app/style.css" 'url("./fonts/' $"url\(\"../($fonts)/"
    let app = $"app-(dir-hash $"($stage)/app")"
    mv $"($stage)/app" $"($out)/($app)"
    let unkernel = $"vendor/unkernel-(dir-hash $"($stage)/unkernel")"
    mv $"($stage)/unkernel" $"($out)/($unkernel)"
    let ghostty = $"vendor/ghostty-web-(dir-hash $"($stage)/ghostty-web")"
    mv $"($stage)/ghostty-web" $"($out)/($ghostty)"
    let monaco = if $ide {
        let m = $"vendor/monaco-(dir-hash $"($stage)/monaco")"
        mv $"($stage)/monaco" $"($out)/($m)"
        $m
    } else { null }
    if not ($image | path exists) { error make { msg: $"($image) missing; run nu scripts/build-image.nu --track ($track.id)" } }
    let distro = $"distros/course-(open --raw $image | hash sha256 | str substring 0..11).erofs"
    cp $image $"($out)/($distro)"
    rm -rf $stage

    # index.html names exactly this set.
    let names = { app: $app, fonts: $fonts, unkernel: $unkernel, ghostty: $ghostty, distro: $distro } | merge (if $ide { { monaco: $monaco } } else { {} })
    let build = ($names | to json --raw | hash sha256 | str substring 0..11)
    cp web/index.html web/sw.js LICENSE NOTICE.md $out
    if $track.site.og_image != null { cp $"tracks/($track.id)/($track.site.og_image)" $"($out)/og-image.jpg" }
    let html = $"($out)/index.html"
    # The track: its title, description and what main.js needs.
    let page = ($track | select id layout memory_mib progress_key osc_app state_dir | to json --raw | esc-html)
    replace-in $html '<meta name="course-track" content="{}">' (
        [$'<meta name="course-track" content="($page)">']
        | append (if $ide { [
            $'  <meta name="course-monaco" content="./($monaco)/">'
            $'  <meta name="course-lessons" content="./($app)/lessons.json">'
        ] } else { [] })
        | str join "\n"
    )
    # What the Service Worker keeps after a boot: this build's directories
    # (with a trailing slash) and its image.
    let keep = ($names | values | each {|n| if ($n | str ends-with ".erofs") { $n } else { $"($n)/" } } | str join ",")
    replace-in $html '<meta name="course-files" content="">' $'<meta name="course-files" content="($keep)">'
    replace-in $html '<title>Nushell course</title>' $"<title>($track.title | esc-html)</title>"
    replace-in $html '<span class="title">Nushell course</span>' $'<span class="title">($track.title | esc-html)</span>'
    replace-in $html 'content="An interactive Nushell course that runs a real Linux and Nushell in your browser tab. No install, no server."' $'content="($track.site.description | esc-html)"'
    replace-in $html '"./vendor/unkernel/web.mjs"' $'"./($unkernel)/web.mjs"'
    replace-in $html '"./vendor/ghostty-web/ghostty-web.js"' $'"./($ghostty)/ghostty-web.js"'
    replace-in $html '"./style.css"' $'"./($app)/style.css"'
    replace-in $html '"./main.js"' $'"./($app)/main.js"'
    replace-in $html '<meta name="course-build" content="dev">' $'<meta name="course-build" content="($build)">'
    replace-in $html '<meta name="course-distro" content="./distros/course.erofs">' $'<meta name="course-distro" content="./($distro)">'
    { build: $build, ...$names } | to json | save --force $"($out)/build.json"

    if ($url | is-not-empty) {
        if not ($url =~ '^https?://') { error make { msg: $"--site-url must be an absolute http(s) URL, got ($url)" } }
        let url = if ($url | str ends-with "/") { $url } else { $"($url)/" }
        replace-marker $html "social-meta:" (social-meta $url $track.site)
        replace-marker $html "analytics:" (analytics)
        print $"social meta tags and page-view counter for ($url)"
    }

    if $with_alpine {
        let alpine = (node -e 'import("unkernel").then(m => m.fetchDistro("alpine")).then(p => console.log(p))' | str trim)
        cp $alpine $"($out)/distros/alpine.erofs"
    }
    print $"($track.id): build ($build) in ($out | path relative-to $root): ($names | values | str join ', ')"
}
