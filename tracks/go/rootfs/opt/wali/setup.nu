# The Go course's shell setup. The guest's init runs Nushell with
# `--execute "source /opt/wali/setup.nu"`, so what this file defines stays
# defined at the prompt. HOME is /root; everything here is redone on every
# boot. Everything below is plain Nushell.
#
# Go is on the system's disk at /usr/local/go (its bin/ is init's PATH,
# with nu and gopls), its settings (CGO_ENABLED=0, GOTOOLCHAIN=local,
# GOPROXY=off) in /usr/local/go/go.env. The build cache (and gopls's) for
# the packages the lessons use is on that disk too, under a writable
# overlay at ~/.cache/go-build (init, from the page's wali_args).

# ~/course is the page's (kept in the browser); progress goes in it too,
# in .state, which the page keeps under its own key.
$env.COURSE_WORK = "/root/course"
$env.COURSE_STATE = "/root/course/.state"

source /opt/training/trainer.nu
source /opt/course/look.nu

# The welcome text, wrapped to the terminal's width.
def "course banner" [] {
    let cols = (course width)
    let width = ([$cols 64] | math min)
    let rule = ("" | fill --character "━" --width ($width - 2) | ansi gradient --fgstart '0x89dceb' --fgend '0xcba6f7')
    let say = {|text| print ($text | course wrap $cols) }
    print ""
    do $say $"(ansi { fg: $MOCHA.sky attr: b })\u{e627}  Welcome to the Go course!(ansi reset)"
    print $"  ($rule)"
    do $say $"(ansi { fg: $MOCHA.subtext })A real Linux with the Go (version-of-go) toolchain runs in your browser tab, compiled to WebAssembly. Write code in the editor, run it here. This shell is Nushell.(ansi reset)"
    print ""
    let done = (course done | length)
    let next = (course next)
    if $done > 0 and $next != null {
        do $say $"(ansi { fg: $MOCHA.green })\u{f02d}(ansi reset)  Welcome back: ($done) of ($env.COURSE_TOTAL) done. Continue with (ansi { fg: $MOCHA.peach })lesson ($next)(ansi reset)."
    } else if $done > 0 {
        do $say $"(ansi { fg: $MOCHA.green })\u{f02d}(ansi reset)  Welcome back: all ($env.COURSE_TOTAL) lessons done. (ansi { fg: $MOCHA.peach })lesson reset(ansi reset) starts over."
    } else {
        do $say $"(ansi { fg: $MOCHA.green })\u{f02d}(ansi reset)  Pick a lesson on the left, or type (ansi { fg: $MOCHA.peach })lesson 1(ansi reset) to start."
    }
    print ""
}

def version-of-go [] { open --raw /usr/local/go/VERSION | lines | first | str replace "go" "" | str replace --regex '-wali\d+$' '' }

course banner
