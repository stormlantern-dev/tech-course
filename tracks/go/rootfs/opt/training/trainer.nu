# The Go course trainer: `lesson` opens lessons, `check` checks your code.
#
# Loaded from the guest's /opt/wali/setup.nu. Each lesson is a directory
# in lessons/ next to this file, named <nn>-<slug>:
#
#   lesson.nuon   { title, files: [editable files], hint, run?: "go test",
#                   check: { kind, ... } }
#   lesson.md     the explanation (the page shows it), ending in
#                 "## Assignment", which `lesson <nr>` prints here too
#   starter/      the files a learner starts with (with go.mod)
#   solution/     a solution: the same files, filled in
#   check/        what `check` adds or compares, by kind:
#     test    *_test.go files (any directory) added to your code; every
#             test must pass
#     output  expected.txt: what your program must print (input.txt, if
#             there, is its stdin)
#     tests   you write the tests: impl/ is the code they run against (and
#             must pass), mutants/<name>/ are broken copies of it, which
#             your tests must each catch (fail on)
#
# Your copy of a lesson lives in ~/course/<nn>-<slug>/ (COURSE_WORK), made
# from starter/ the first time you open it.
#
# The guest has no coreutils: everything here is Nushell's own commands,
# go and the programs it builds.
#
# Environment (for tests on a host): TRAINING_DIR (default /opt/training),
# COURSE_WORK (default ~/course), COURSE_STATE (where progress is kept,
# default ~/.local/share/go-course), COURSE_TIMEOUT (go test's
# -timeout in seconds, default 180).

# Catppuccin Mocha
const C = {
    mauve: "#cba6f7"
    blue: "#89b4fa"
    green: "#a6e3a1"
    red: "#f38ba8"
    yellow: "#f9e2af"
    peach: "#fab387"
    teal: "#94e2d5"
    text: "#cdd6f4"
    sub: "#a6adc8"
    overlay: "#6c7086"
}

def "course dir" [] { $env.TRAINING_DIR? | default "/opt/training" }
def "course work" [] { $env.COURSE_WORK? | default ($env.HOME | path join course) }

# All lessons: id (from the directory name), dir, slug and lesson.nuon's fields.
def "course lessons" [] {
    ls (course dir | path join lessons)
    | where type == dir
    | get name
    | where {|d| $d | path join lesson.nuon | path exists }
    | sort
    | each {|d|
        let base = ($d | path basename)
        let meta = (open ($d | path join lesson.nuon))
        { id: ($base | split row "-" | first | into int), dir: $d, slug: $base, ...$meta }
    }
}

def "course lesson" [nr: int] {
    let found = (course lessons | where id == $nr)
    if ($found | is-empty) {
        let ids = (course lessons | get id)
        error make {
            msg: $"There is no lesson ($nr)."
            help: $"Lessons are numbered ($ids | first) to ($ids | last). Type `lesson` for the list."
        }
    }
    $found | first
}

# Where a lesson's files are for the learner.
def "course workdir" [l: record] { course work | path join $l.slug }

# Progress: { v: 1, passed: [lesson ids], current: lesson id or null }.
# The page keeps a copy in the browser's localStorage and puts it back here
# at boot; every change is sent to the page with `course emit`.
const PROGRESS_VERSION = 1

def "course state-file" [] {
    $env.COURSE_STATE? | default ($env.HOME | path join .local share go-course) | path join progress.json
}

def "course progress" [] {
    let empty = { v: $PROGRESS_VERSION, passed: [], current: null }
    let f = (course state-file)
    if not ($f | path exists) { return $empty }
    let raw = (try { open --raw $f | from json } catch { null })
    if ($raw | describe | str starts-with "record") == false { return $empty }
    if ($raw.v? != $PROGRESS_VERSION) { return $empty }
    let ids = (course lessons | get id)
    let passed = (try { $raw.passed? | default [] | where {|x| ($x | describe) == "int" and $x in $ids } | uniq | sort } catch { [] })
    let current = if (($raw.current? | describe) == "int") and ($raw.current in $ids) { $raw.current } else { null }
    { v: $PROGRESS_VERSION, passed: $passed, current: $current }
}

def "course done" [] { (course progress).passed }

# Tell the page: a private OSC sequence that the page takes out of the
# output before the terminal sees it (and that terminals ignore anyway).
# Progress records, and { event: ... } messages (files changed).
def "course emit" [p: record] {
    print --no-newline $"\e]7737;go-course;($p | to json --raw)\u{7}"
}

def "course save" [p: record] {
    let f = (course state-file)
    mkdir ($f | path dirname)
    $p | to json --raw | save --force $f
    course emit $p
}

def "course mark-done" [nr: int] {
    let p = (course progress)
    let next = (course lessons | where id > $nr | get id | first 1)
    course save {
        v: $PROGRESS_VERSION
        passed: ($p.passed | append $nr | uniq | sort)
        current: (if ($next | is-empty) { $nr } else { $next.0 })
    }
}

def "course next" [] {
    let p = (course progress)
    if $p.current != null and not ($p.current in $p.passed) { return $p.current }
    let open = (course lessons | where {|l| not ($l.id in $p.passed) } | get id)
    if ($open | is-empty) { null } else { $open | first }
}

def paint [color: string, text: string, --bold (-b)] {
    let style = if $bold { {fg: ($C | get $color), attr: b} } else { {fg: ($C | get $color)} }
    $"(ansi $style)($text)(ansi reset)"
}

# Markdown inline: `code` → coloured; **word** and *word* → bold.
def "course inline" [line: string] {
    $line
    | str replace --all --regex '\[([^\]`]+)\]\((https?:[^)\s]+)\)' '$1'
    | str replace --all --regex '`([^`]+)`' $"(ansi {fg: ($C.peach)})$1(ansi reset)"
    | str replace --all --regex '\*\*([^*]+)\*\*' $"(ansi {fg: ($C.text), attr: b})$1(ansi reset)"
    | str replace --all --regex '(^|\s)\*([^*\s][^*]*)\*' $"$1(ansi {fg: ($C.text), attr: b})$2(ansi reset)"
}

def "course width" [] { try { (term size).columns } catch { 80 } }

# Word-wrap styled text to `width` visible columns (ANSI codes do not
# count), every line starting with `indent`.
def "course wrap" [width: int, --indent: string = "  "]: string -> string {
    let room = ([($width - ($indent | str length) - 1) 20] | math max)
    mut lines = []
    mut cur = ""
    for w in ($in | split row " " | where $it != "") {
        let cand = if ($cur | is-empty) { $w } else { $"($cur) ($w)" }
        if ($cand | ansi strip | str length) <= $room or ($cur | is-empty) {
            $cur = $cand
        } else {
            $lines = ($lines | append $cur)
            $cur = $w
        }
    }
    $lines | append $cur | each {|l| $"($indent)($l)" } | str join "\n"
}

# A small Markdown renderer for the terminal: paragraphs re-wrapped,
# bullets, headings, and fenced code blocks shown as they are.
def "course render" [text: string] {
    let width = ((course width) | [$in 76] | math min)
    mut out = []
    mut para = []
    mut code = false
    for line in ($text | lines) {
        if ($line | str starts-with "```") {
            if not ($para | is-empty) { $out = ($out | append (course inline ($para | str join " ") | course wrap $width)); $para = [] }
            $code = not $code
            continue
        }
        if $code {
            $out = ($out | append $"    (paint teal $line)")
            continue
        }
        let t = ($line | str trim)
        if ($t | is-empty) {
            if not ($para | is-empty) { $out = ($out | append (course inline ($para | str join " ") | course wrap $width)); $para = [] }
            $out = ($out | append "")
        } else if ($t | str starts-with "#") {
            if not ($para | is-empty) { $out = ($out | append (course inline ($para | str join " ") | course wrap $width)); $para = [] }
            $out = ($out | append $"  (paint mauve --bold ($t | str replace --regex '^#+\s*' ''))")
        } else if ($t =~ '^[-*] ') {
            if not ($para | is-empty) { $out = ($out | append (course inline ($para | str join " ") | course wrap $width)); $para = [] }
            let item = (course inline ($t | str substring 2..) | course wrap $width --indent "    ")
            $out = ($out | append $"  (paint overlay '•') ($item | str substring 4..)")
        } else {
            $para = ($para | append $t)
        }
    }
    if not ($para | is-empty) { $out = ($out | append (course inline ($para | str join " ") | course wrap $width)) }
    $out | str join "\n" | str replace --all --regex '\n{3,}' "\n\n"
}

# The "## Assignment" part of a lesson's text.
def "course assignment" [l: record] {
    let md = (open --raw ($l.dir | path join lesson.md))
    let parts = ($md | split row "## Assignment")
    if ($parts | length) < 2 { "" } else { $parts | last | str trim }
}

def "course rule" [] {
    let width = (course width) | [$in 72] | math min
    paint overlay ("─" | fill --character "─" --width $width)
}

# Make the learner's copy of a lesson from its starter files, unless it is
# there already.
def "course ensure-work" [l: record] {
    let dest = (course workdir $l)
    if not ($dest | path exists) {
        mkdir $dest
        cp -r ...(glob ($l.dir | path join starter "*")) $dest
    }
    $dest
}

# Open a lesson (and cd into its files), or show the list of lessons.
#
# Examples:
#   lesson            the list, with your progress
#   lesson 3          lesson 3: its assignment, and cd into its files
#   lesson 3 --hint   a hint
#   lesson 3 --solution   a solution (try it yourself first!)
#   lesson 3 --restart    throw your files away and start from the starter files
def --env lesson [
    nr?: int        # the lesson to open
    --hint (-h)     # show a hint for the assignment
    --solution (-s) # show a solution
    --restart       # put the starter files back (asks first)
    --yes (-y)      # with --restart: do not ask
] {
    if $nr == null {
        let done = (course done)
        let all = (course lessons)
        print $"\n  (paint mauve --bold 'Go course') (paint sub $'— ($done | length) of ($all | length) done')\n"
        $all | each {|l|
            let mark = if $l.id in $done { paint green "✓" } else { paint overlay "·" }
            print $"  ($mark) (paint blue ($l.id | fill --alignment right --width 2)) ($l.title)"
        } | ignore
        let next = (course next)
        if $next == null {
            print $"\n  (paint green --bold 'All lessons done!') (paint sub 'Type') (paint peach 'lesson reset') (paint sub 'to start over.')\n"
        } else if ($done | is-empty) {
            print $"\n  Type (paint peach 'lesson 1') to start, or (paint peach 'lesson <nr>') for any lesson.\n"
        } else {
            print $"\n  Continue with (paint peach $'lesson ($next)'), or (paint peach 'lesson <nr>') for any lesson.\n"
        }
        return
    }
    let l = (course lesson $nr)
    if $hint {
        print $"\n($"(paint yellow --bold 'Hint:') (course inline $l.hint)" | course wrap (course width))\n"
        return
    }
    if $solution {
        print $"\n  (paint yellow --bold 'A solution:')"
        for f in $l.files {
            let src = ($l.dir | path join solution $f)
            if ($src | path exists) {
                print $"\n  (paint blue --bold $f)"
                print (open --raw $src | lines | each {|x| $"    ($x)" } | str join "\n")
            }
        }
        print ""
        return
    }
    if $restart {
        let dest = (course workdir $l)
        if not $yes {
            let answer = (input $"  Replace your files in (paint peach ($dest | str replace $env.HOME '~')) with the starter files? (paint sub '[y/N]') ")
            if ($answer | str lowercase | str trim) not-in [y yes] {
                print $"  (paint sub 'Nothing changed.')"
                return
            }
        }
        # Empty the directory instead of removing it: the shell is often
        # in it (Nushell will not remove the current directory or a parent
        # of it), and it should stay there.
        if ($dest | path exists) {
            ls --all $dest | get name | each {|f| rm -rf $f } | ignore
            cp -r ...(glob ($l.dir | path join starter "*")) $dest
        } else {
            course ensure-work $l | ignore
        }
        course emit { event: "files", lesson: $nr }
        print $"  (paint green '✓') Starter files are back."
    }
    let dest = (course ensure-work $l)
    cd $dest
    let p = (course progress)
    if $p.current != $nr { course save ($p | update current $nr) }
    course emit { event: "open", lesson: $nr }
    print ""
    print $"  (paint mauve --bold $'Lesson ($l.id)') (paint text --bold $l.title)"
    print (course rule)
    print (course render (course assignment $l))
    print ""
    print ($"(paint sub 'Your files:') ($l.files | each {|f| paint peach $f } | str join ', ') (paint sub 'in') (paint peach ($dest | str replace $env.HOME '~'))" | course wrap (course width))
    # lesson.nuon's `run`: how to try the code (a package without main
    # cannot `go run`).
    let run = ($l.run? | default (if $l.check.kind == "tests" { "go test" } else { "go run ." }))
    print ($"(paint sub 'Try it with') (paint peach $run)(paint sub ', check it with') (paint peach 'check')(paint sub ', stuck?') (paint peach $'lesson ($nr) --hint')" | course wrap (course width))
    print ""
}

# Which lesson `check` means: the one whose files you are in, else the
# current one.
def "course here" [] {
    let work = (course work)
    let pwd = $env.PWD
    let found = (course lessons | where {|l| let d = (course workdir $l); $pwd == $d or ($pwd | str starts-with $"($d)/") })
    if not ($found | is-empty) { return ($found | first | get id) }
    (course progress).current
}

# Run an external command in a directory; returns `complete`'s record.
# (The guest has no coreutils, so no timeout(1): go test has its own
# -timeout, and a program that hangs stops with ctrl-c.)
def --wrapped "course run" [dir: path, ...cmd: string] {
    cd $dir
    ^$cmd.0 ...($cmd | skip 1) | complete
}

# `go test -json` → { build: [lines], tests: [{ name, ok, output }], ok }.
def "course test-json" [r: record] {
    let events = ($r.stdout | lines | where ($it | str starts-with "{") | each {|l| try { $l | from json } catch { null } } | compact)
    let build = ($events | where Action? == "build-output" | get Output | str join "" | lines | where not ($it | str starts-with "#"))
    let tests = (
        $events
        | where ($it.Test? | is-not-empty) and $it.Action in [pass fail skip]
        | each {|e|
            let out = ($events | where Test? == $e.Test and Action == "output" and OutputType? in ["error" "error-continue"] | get Output | str join "" | str trim --right)
            { name: $e.Test, ok: ($e.Action != "fail"), skipped: ($e.Action == "skip"), output: $out }
        }
    )
    let pkg_fail = ($events | where ($it.Test? | is-empty) and Action == "fail" | is-not-empty)
    # Output of a package that failed outside any test (a panic in init, a
    # test binary that exited): what it printed.
    let loose = ($events | where ($it.Test? | is-empty) and Action == "output" | get Output | where not ($it =~ '^(FAIL|ok|PASS)\b') | str join "" | str trim --right)
    {
        build: $build
        tests: $tests
        ok: ($r.exit_code == 0 and not $pkg_fail and ($build | is-empty))
        loose: $loose
        exit_code: $r.exit_code
        stderr: ($r.stderr | str trim)
    }
}

def "course indent" [text: string, pad: string = "      "] {
    $text | lines | each {|x| $"($pad)($x)" } | str join "\n"
}

def "course show-build" [lines: list<string>] {
    print $"\n  (paint red --bold '✗ It does not compile yet:')"
    $lines | first 15 | each {|x| print $"    (paint red $x)" } | ignore
    if ($lines | length) > 15 { print $"    (paint overlay $'… and ($lines | length | $in - 15) more lines')" }
}

# Copy the learner's lesson files into a fresh directory.
def "course stage" [l: record, work: path] {
    let tmp = (mktemp --directory --tmpdir go-check-XXXXXX)
    cp -r ...(glob ($work | path join "*")) $tmp
    $tmp
}

def "course check-test" [l: record, work: path] {
    let tmp = (course stage $l $work)
    cp -r ...(glob ($l.dir | path join check "*")) $tmp
    let r = (course test-json (course run $tmp go test -json -count=1 -vet=off $"-timeout=($env.COURSE_TIMEOUT? | default 180)s" ./...))
    rm -rf $tmp
    if not ($r.build | is-empty) { course show-build $r.build; return false }
    if ($r.tests | is-empty) {
        print $"\n  (paint red --bold '✗ The checks did not run.') (paint sub $'go test exited with ($r.exit_code).')"
        if ($r.loose | is-not-empty) { print (course indent $r.loose "    ") }
        if ($r.stderr | is-not-empty) { print (course indent $r.stderr "    ") }
        return false
    }
    print ""
    for t in ($r.tests | where not ($it.name | str contains "/") or not $it.ok) {
        if $t.ok {
            print $"  (paint green '✓') ($t.name)"
        } else {
            print $"  (paint red '✗') ($t.name)"
            if ($t.output | is-not-empty) { print (paint sub (course indent ($t.output | str replace --all --regex '(?m)^\s*\S+_test\.go:\d+: ' ''))) }
        }
    }
    if (not $r.ok) and ($r.loose | is-not-empty) and ($r.tests | all {|t| $t.ok }) {
        print $"  (paint red '✗') the test program failed:"
        print (paint sub (course indent $r.loose))
    }
    $r.ok and ($r.tests | all {|t| $t.ok })
}

def "course check-output" [l: record, work: path] {
    let tmp = (course stage $l $work)
    let b = (course run $tmp go build -o prog .)
    if $b.exit_code != 0 {
        rm -rf $tmp
        course show-build ($b.stderr | lines | where not ($it | str starts-with "#"))
        return false
    }
    let input_file = ($l.dir | path join check input.txt)
    let run = if ($input_file | path exists) {
        do { cd $tmp; open --raw $input_file | ^./prog | complete }
    } else {
        do { cd $tmp; ^./prog | complete }
    }
    rm -rf $tmp
    let norm = {|s| $s | lines | each {|x| $x | str trim --right } | str join "\n" | str trim --right }
    let want = (do $norm (open --raw ($l.dir | path join check expected.txt)))
    let got = (do $norm $run.stdout)
    if $run.exit_code != 0 {
        print $"\n  (paint red --bold '✗ Your program exited with status') (paint peach ($run.exit_code | into string))(paint red --bold '.')"
        if ($run.stderr | is-not-empty) { print (paint sub (course indent ($run.stderr | str trim) "    ")) }
        return false
    }
    if $got == $want { return true }
    print $"\n  (paint red --bold '✗ Not yet.') (paint sub 'Expected this output:')"
    print (course indent $want "    ")
    print $"  (paint sub 'Your program printed:')"
    print (if ($got | is-empty) { $"    (paint overlay '(nothing)')" } else { course indent $got "    " })
    false
}

def "course check-tests" [l: record, work: path] {
    let tests = (glob ($work | path join "**" "*_test.go"))
    let has_test = ($tests | any {|f| open --raw $f | str contains "func Test" })
    if not $has_test {
        print $"\n  (paint red --bold '✗ Not yet.') Write your tests in a file ending in (paint peach '_test.go'), with a (paint peach 'func TestXxx(t *testing.T)')."
        return false
    }
    # Your tests against the real code: they must pass.
    let real = (course stage $l $work)
    cp -r ...(glob ($l.dir | path join check impl "*")) $real
    let r = (course test-json (course run $real go test -json -count=1 -vet=off $"-timeout=($env.COURSE_TIMEOUT? | default 180)s" ./...))
    rm -rf $real
    if not ($r.build | is-empty) { course show-build $r.build; return false }
    if not $r.ok {
        print $"\n  (paint red --bold '✗ Your tests fail on code that is right:')"
        for t in ($r.tests | where not $it.ok) {
            print $"  (paint red '✗') ($t.name)"
            if ($t.output | is-not-empty) { print (paint sub (course indent $t.output)) }
        }
        return false
    }
    print $"\n  (paint green '✓') your tests pass on the real code"
    # Each mutant must make at least one of your tests fail.
    let mutants = (ls ($l.dir | path join check mutants) | where type == dir | get name | sort)
    mut caught = 0
    for m in $mutants {
        let dir = (course stage $l $work)
        cp -r ...(glob ($m | path join "*")) $dir
        let about = if ($m | path join ABOUT | path exists) { open --raw ($m | path join ABOUT) | str trim } else { $m | path basename }
        let mr = (course test-json (course run $dir go test -json -count=1 -vet=off $"-timeout=($env.COURSE_TIMEOUT? | default 180)s" ./...))
        rm -rf $dir
        if not ($mr.build | is-empty) {
            # Your tests use something the broken copy does not have: that
            # is not catching the bug.
            print $"  (paint red '✗') does not compile with: ($about)"
            course show-build $mr.build
        } else if $mr.ok {
            print $"  (paint red '✗') not caught: ($about)"
        } else {
            $caught += 1
            print $"  (paint green '✓') caught: ($about)"
        }
    }
    if $caught < ($mutants | length) {
        print $"\n  (paint yellow $'Your tests caught ($caught) of ($mutants | length) bugs.') (paint sub 'Add cases that would notice the others.')"
        return false
    }
    true
}

# Check your code for a lesson: build it and run the lesson's tests on it.
#
# Without a number it checks the lesson whose files you are in (or the one
# you opened last).
#
# Example:
#   check        the lesson you are working on
#   check 3      lesson 3
def check [
    nr?: int # the lesson (default: the one you are in)
] {
    let nr = if $nr == null { course here } else { $nr }
    if $nr == null {
        print $"\n  (paint sub 'Which lesson? Open one with') (paint peach 'lesson 1') (paint sub 'or give its number:') (paint peach 'check 1')\n"
        return
    }
    let l = (course lesson $nr)
    let work = (course workdir $l)
    if not ($work | path exists) {
        print $"\n  (paint sub 'Open the lesson first:') (paint peach $'lesson ($nr)')\n"
        return
    }
    print $"  (paint overlay $'Checking lesson ($nr)…')"
    let ok = match $l.check.kind {
        "test" => (course check-test $l $work)
        "output" => (course check-output $l $work)
        "tests" => (course check-tests $l $work)
        $k => { error make { msg: $"lesson ($nr): unknown check kind ($k)" } }
    }
    if $ok {
        course mark-done $nr
        let next = (course lessons | where id > $nr | get id | first 1)
        print $"\n  (paint green --bold '✓ Correct!') (paint sub $'Lesson ($nr) done.')"
        if ($next | is-empty) {
            print $"  (paint mauve --bold 'That was the last lesson. Well done!') (paint sub 'Type') (paint peach 'lesson') (paint sub 'for an overview.')\n"
        } else {
            print $"  (paint sub 'Next:') (paint peach $'lesson ($next.0)')\n"
        }
    } else {
        print $"\n  (paint sub 'Stuck?') (paint peach $'lesson ($nr) --hint')\n"
    }
}

# Forget all progress, here and in the browser (your files stay).
def "lesson reset" [
    --yes (-y) # do not ask
] {
    if not $yes {
        let answer = (input $"  Reset all lesson progress? (paint sub '[y/N]') ")
        if ($answer | str lowercase | str trim) not-in [y yes] {
            print $"  (paint sub 'Nothing changed.')"
            return
        }
    }
    course save { v: $PROGRESS_VERSION, passed: [], current: null }
    print $"  (paint green '✓') Progress reset. Type (paint peach 'lesson 1') to start."
}
