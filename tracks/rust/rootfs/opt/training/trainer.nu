# The Rust course trainer: `lesson` opens lessons, `check` checks your code.
#
# Made from the Go course's trainer (tracks/go/rootfs/opt/training/
# trainer.nu); the lessons have the same layout. Loaded from the guest's
# /opt/wali/setup.nu. Each lesson is a directory in lessons/ next to this
# file, named <nn>-<slug>:
#
#   lesson.nuon   { title, files: [editable files], hint, run?: "cargo test",
#                   check: { kind, ... } }
#   lesson.md     the explanation (the page shows it), ending in
#                 "## Assignment", which `lesson <nr>` prints here too
#   starter/      the files a learner starts with (with Cargo.toml)
#   solution/     a solution: the same files, filled in
#   check/        what `check` adds or compares, by kind:
#     test    *.rs files, added to a copy of your code as integration tests
#             (tests/); every test must pass
#     output  expected.txt: what your program must print (input.txt, if
#             there, is its stdin)
#     tests   you write the tests (in tests/): impl/ is the code they run
#             against (and must pass), mutants/<name>/ are broken copies
#             of it (with a one-line ABOUT), which your tests must each
#             catch (fail on)
#
# Your copy of a lesson lives in ~/course/<nn>-<slug>/ (COURSE_WORK), made
# from starter/ the first time you open it.
#
# The guest has no coreutils: everything here is Nushell's own commands,
# cargo and the programs it builds. Build output is in CARGO_TARGET_DIR
# (on the guest's tmpfs), not next to the code.
#
# Environment (for tests on a host): TRAINING_DIR (default /opt/training),
# COURSE_WORK (default ~/course), COURSE_STATE (where progress is kept,
# default ~/.local/share/rust-course).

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

# Progress: { v: PROGRESS_VERSION, passed: [lesson ids], current: lesson id or null }.
# The page keeps a copy in the browser's localStorage and puts it back here
# at boot; every change is sent to the page with `course emit`.
const PROGRESS_VERSION = 2

def "course state-file" [] {
    $env.COURSE_STATE? | default ($env.HOME | path join .local share rust-course) | path join progress.json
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
    print --no-newline $"\e]7737;rust-course;($p | to json --raw)\u{7}"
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
        print $"\n  (paint mauve --bold 'Rust course') (paint sub $'— ($done | length) of ($all | length) done')\n"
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
    # lesson.nuon's `run`: how to try the code (a library has no main to
    # `cargo run`).
    let run = ($l.run? | default "cargo run")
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

# Run cargo in a directory; returns `complete`'s record.
def --wrapped "course cargo" [dir: path, ...args: string] {
    cd $dir
    ^cargo ...$args | complete
}

def "course indent" [text: string, pad: string = "      "] {
    $text | lines | each {|x| $"($pad)($x)" } | str join "\n"
}

# The compiler's errors from cargo's stderr: from the first "error" on,
# without cargo's own closing lines.
def "course build-errors" [stderr: string] {
    let lines = ($stderr | ansi strip | lines)
    let from = ($lines | enumerate | where {|x| $x.item =~ '^error' } | get index | first 1)
    if ($from | is-empty) { return ($lines | where ($it | str trim | is-not-empty) | last 15) }
    $lines | skip $from.0 | where not ($it =~ '^error: could not compile') | where not ($it =~ '^\s*(Compiling|Finished|Running|Blocking|Locking|Adding)\b')
}

def "course show-build" [lines: list<string>] {
    print $"\n  (paint red --bold '✗ It does not compile yet:')"
    $lines | first 20 | each {|x| print $"    (paint red $x)" } | ignore
    if ($lines | length) > 20 { print $"    (paint overlay $'… and ($lines | length | $in - 20) more lines')" }
}

# A copy of the learner's lesson files plus the lesson's checks, in a fixed
# place per lesson, so the next check only rebuilds what changed.
def "course stage" [l: record, work: path] {
    let dir = ("/tmp/rust-check" | path join $l.slug)
    if ($dir | path exists) { rm -rf $dir }
    mkdir $dir
    cp -r ...(glob ($work | path join "*")) $dir
    $dir
}

# The package's name from Cargo.toml, for the binary's path.
def "course package" [work: path] {
    open ($work | path join Cargo.toml) | get package.name
}

def "course target" [] { $env.CARGO_TARGET_DIR? | default "target" }

# Run cargo's tests in `dir` with JSON results (nightly libtest; the host
# tests set RUSTC_BOOTSTRAP) → { build: [compiler errors], tests: [libtest
# events], exit_code, stderr }.
def --wrapped "course test-run" [dir: path, ...args: string] {
    let r = (course cargo $dir test --quiet --color never ...$args -- -Z unstable-options --format json)
    let events = ($r.stdout | lines | where ($it | str starts-with "{") | each {|x| try { $x | from json } catch { null } } | compact)
    let tests = ($events | where type? == "test" and event? in [ok failed ignored])
    let errors = (course build-errors $r.stderr)
    let build = if ($tests | is-empty) and ($errors | any {|x| $x =~ '^error' }) { $errors } else { [] }
    { build: $build, tests: $tests, exit_code: $r.exit_code, stderr: $r.stderr, errors: $errors }
}

# A failed test's own message, without libtest's framing.
def "course test-message" [t: record] {
    # libtest's "---- name stderr ----" header, the panic's location and the
    # backtrace note are noise here; the message is what helps.
    $t.stdout? | default "" | lines | where not ($it =~ '^(---- .* ----$|thread .* panicked at|note: run with `RUST_BACKTRACE)') | where ($it | str trim | is-not-empty) | str join "\n" | str trim
}

def "course show-tests" [tests: list] {
    for t in $tests {
        let name = ($t.name | str replace --regex '^.*::' '')
        if $t.event == "ok" {
            print $"  (paint green '✓') ($name)"
        } else {
            print $"  (paint red '✗') ($name)"
            let out = (course test-message $t)
            if ($out | is-not-empty) { print (paint sub (course indent $out)) }
        }
    }
}

def "course check-test" [l: record, work: path] {
    let tmp = (course stage $l $work)
    mkdir ($tmp | path join tests)
    cp ...(glob ($l.dir | path join check "*.rs")) ($tmp | path join tests)
    let r = (course test-run $tmp --test course_check)
    if not ($r.build | is-empty) { course show-build $r.build; return false }
    if ($r.tests | is-empty) {
        print $"\n  (paint red --bold '✗ The checks did not run.') (paint sub $'cargo test exited with ($r.exit_code).')"
        if ($r.stderr | is-not-empty) { print (course indent ($r.errors | str join "\n") "    ") }
        return false
    }
    print ""
    course show-tests $r.tests
    ($r.tests | all {|t| $t.event != "failed" }) and $r.exit_code == 0
}

# kind "tests": you write the tests (in tests/). They must pass on the
# lesson's real code (check/impl/, copied over yours) and fail on every
# broken copy of it (check/mutants/<name>/, with a one-line ABOUT).
def "course check-tests" [l: record, work: path] {
    let mine = (glob ($work | path join tests "**" "*.rs"))
    if not ($mine | any {|f| open --raw $f | str contains "#[test]" }) {
        print $"\n  (paint red --bold '✗ Not yet.') Write your tests in (paint peach 'tests/'), each a function marked (paint peach '#[test]')."
        return false
    }
    let real = (course stage $l $work)
    cp -r ...(glob ($l.dir | path join check impl "*")) $real
    let r = (course test-run $real --tests)
    if not ($r.build | is-empty) { course show-build $r.build; return false }
    if ($r.tests | is-empty) {
        print $"\n  (paint red --bold '✗ No tests ran.') (paint sub $'cargo test exited with ($r.exit_code).')"
        return false
    }
    if ($r.tests | any {|t| $t.event == "failed" }) or $r.exit_code != 0 {
        print $"\n  (paint red --bold '✗ Your tests fail on code that is right:')"
        course show-tests ($r.tests | where event == "failed")
        return false
    }
    let n = ($r.tests | length)
    print $"\n  (paint green '✓') (if $n == 1 { 'your test passes' } else { $'your ($n) tests pass' }) on the real code"
    let mutants = (ls ($l.dir | path join check mutants) | where type == dir | get name | sort)
    mut caught = 0
    for m in $mutants {
        let dir = (course stage $l $work)
        cp -r ...(glob ($l.dir | path join check impl "*")) $dir
        cp -r ...(glob ($m | path join "*")) $dir
        rm -f ($dir | path join ABOUT)
        let about = if ($m | path join ABOUT | path exists) { open --raw ($m | path join ABOUT) | str trim } else { $m | path basename }
        let mr = (course test-run $dir --tests)
        if not ($mr.build | is-empty) {
            # Your tests use something the broken copy does not have: that
            # is not catching the bug.
            print $"  (paint red '✗') does not compile with: ($about)"
            course show-build $mr.build
        } else if ($mr.tests | any {|t| $t.event == "failed" }) {
            $caught += 1
            print $"  (paint green '✓') caught: ($about)"
        } else {
            print $"  (paint red '✗') not caught: ($about)"
        }
    }
    if $caught < ($mutants | length) {
        print $"\n  (paint yellow $'Your tests caught ($caught) of ($mutants | length) bugs.') (paint sub 'Add cases that would notice the others.')"
        return false
    }
    true
}

def "course check-output" [l: record, work: path] {
    let b = (course cargo $work build --quiet --color never)
    if $b.exit_code != 0 {
        course show-build (course build-errors $b.stderr)
        return false
    }
    # wasm32-wali programs are named <package>.wasm.
    let name = (course package $work)
    let prog = ([$name $"($name).wasm"] | each {|n| course target | path join debug $n } | where ($it | path exists) | first)
    let input_file = ($l.dir | path join check input.txt)
    let run = if ($input_file | path exists) {
        do { cd $work; open --raw $input_file | ^$prog | complete }
    } else {
        do { cd $work; ^$prog | complete }
    }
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
