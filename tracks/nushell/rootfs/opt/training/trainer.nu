# The course trainer: `lesson` shows lessons, `check` checks answers.
#
# Loaded from the course user's config.nu. Lessons live in lessons.nuon next
# to this file: id, title, explanation, assignment, hint, solution, and
# check: { expected, compare?, requires? }.
#
#   compare: exact (default) | unordered | json | csv
#   requires: the name of a custom command the learner must define
#
# Environment (for tests on a host): TRAINING_DIR (default /opt/training),
# COURSE_STATE (where progress is kept, default ~/.local/share/nushell-course).

# Catppuccin Mocha
const C = {
    mauve: "#cba6f7"
    blue: "#89b4fa"
    green: "#a6e3a1"
    red: "#f38ba8"
    yellow: "#f9e2af"
    peach: "#fab387"
    text: "#cdd6f4"
    sub: "#a6adc8"
    overlay: "#6c7086"
}

def "course dir" [] { $env.TRAINING_DIR? | default "/opt/training" }

def "course lessons" [] { open (course dir | path join lessons.nuon) }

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

# Progress: { v: 1, passed: [lesson ids], current: lesson id or null }.
# The page keeps a copy in the browser's localStorage and puts it back here
# at boot (main.js); every change is sent to the page with `course emit`.
const PROGRESS_VERSION = 1

def "course state-file" [] {
    $env.COURSE_STATE? | default ($env.HOME | path join .local share nushell-course) | path join progress.json
}

# The saved progress, cleaned: an unreadable file, another version, or ids
# of lessons that no longer exist are dropped, never an error.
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
def "course emit" [p: record] {
    print --no-newline $"\e]7737;nushell-course;($p | to json --raw)\u{7}"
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

# Where to continue: the current lesson, else the first one not passed.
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

# `code` → coloured; *word* → bold.
def "course inline" [line: string] {
    $line
    | str replace --all --regex '`([^`]+)`' $"(ansi {fg: ($C.peach)})$1(ansi reset)"
    | str replace --all --regex '\*([^*]+)\*' $"(ansi {fg: ($C.text), attr: b})$1(ansi reset)"
}

# Explanation text: lines starting with "> " are example commands, shown
# with Nushell's own syntax highlighting.
# The terminal's width, for wrapping; 80 when there is no terminal.
def "course width" [] { try { (term size).columns } catch { 80 } }

# Word-wrap styled text to `width` visible columns (ANSI codes do not
# count), every line starting with `indent`. Wrapping here instead of in the
# terminal keeps words whole on a narrow screen.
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

# Explanation text: paragraphs are re-wrapped to the terminal (at most 72
# columns); lines starting with "> " are example commands, shown with
# Nushell's own syntax highlighting.
def "course render" [text: string] {
    let width = ((course width) | [$in 74] | math min)
    $text | split row "\n\n" | each {|block|
        let block_lines = ($block | lines)
        if ($block_lines | all {|l| $l | str starts-with "> " }) {
            $block_lines | each {|l| $"    (paint overlay '>') ($l | str substring 2.. | nu-highlight)" } | str join "\n"
        } else {
            course inline ($block_lines | str join " ") | course wrap $width
        }
    } | str join "\n\n"
}

def "course rule" [] {
    let width = (try { (term size).columns } catch { 80 }) | [$in 72] | math min
    paint overlay ("─" | fill --character "─" --width $width)
}

# Show a lesson, or the list of lessons.
#
# Examples:
#   lesson          the list, with your progress
#   lesson 1        lesson 1
#   lesson 1 --hint a hint for lesson 1
def lesson [
    nr?: int        # the lesson to show
    --hint (-h)     # show a hint for the assignment
    --solution (-s) # show a solution (try it yourself first!)
] {
    if $nr == null {
        let done = (course done)
        print $"\n  (paint mauve --bold 'Nushell course') (paint sub $'— ($done | length) of (course lessons | length) done')\n"
        course lessons | each {|l|
            let mark = if $l.id in $done { paint green "✓" } else { paint overlay "·" }
            print $"  ($mark) (paint blue ($l.id | fill --alignment right --width 2)) ($l.title)"
        }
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
        if ($l.setup? | is-not-empty) { print $"    ($l.setup | nu-highlight)" }
        print $"    ($'($l.solution) | check ($nr)' | nu-highlight)\n"
        return
    }
    let p = (course progress)
    if $p.current != $nr { course save ($p | update current $nr) }
    print ""
    print $"  (paint mauve --bold $'Lesson ($l.id)') (paint text --bold $l.title)"
    print (course rule)
    print (course render $l.explanation)
    print ""
    print ($"(paint green --bold 'Assignment:') (course inline $l.assignment)" | course wrap (course width))
    print ""
    print ($"(paint sub 'Check your answer with') (paint peach $'your pipeline | check ($nr)')(paint sub ', stuck? ')(paint peach $'lesson ($nr) --hint')" | course wrap (course width))
    print ""
}

# Values that print the same should compare the same: a range is a list.
def "course normalize" [] {
    let v = $in
    if ($v | describe | str starts-with "range") { $v | each {|x| $x } } else { $v }
}

def "course show" [value: any] {
    let text = ($value | table --expand | into string)
    $text | lines | each {|line| $"    ($line)" } | str join "\n"
}

# Compare your pipeline's result with the lesson's expected result.
#
# Put `check` at the end of your pipeline. The result is compared as
# *data*, not as text, so formatting does not matter: a table with the
# right rows and columns is right. If a step before `check` fails, you
# see Nushell's own error, with the place it went wrong.
#
# Examples:
#   open data/services.csv | length | check 1
#   check 1 { open data/services.csv | length }   (also works)
def check [
    nr: int           # the lesson
    answer?: closure  # your pipeline, in braces, instead of piping into check
] {
    # First, so that an error in the steps before `check` (also one raised
    # while a stream is being read) reaches the learner as Nushell's own
    # error, with its labels: never catch it here.
    let piped = $in
    let l = (course lesson $nr)

    if $answer == null and $piped == null {
        print $"\n  (paint yellow --bold 'Nothing to check.') Put (paint peach $'check ($nr)') at the end of your pipeline:"
        print $"    (paint peach $'your pipeline | check ($nr)')\n"
        return
    }
    let spec = $l.check
    let mode = ($spec.compare? | default "exact")

    if ($spec.requires? | is-not-empty) {
        let found = (scope commands | where name == $spec.requires and type == custom)
        if ($found | is-empty) {
            print $"\n  (paint red --bold '✗ Not yet.') Define the command (paint peach $spec.requires) first, with (paint peach 'def').\n"
            return
        }
    }

    # A closure runs from the home directory, so that data/… paths work
    # wherever the learner has cd'ed to (`do` keeps the cd to itself). It
    # is not caught either: its error is Nushell's own, as above.
    let got = if $answer == null {
        $piped | course normalize
    } else {
        let home = $env.HOME
        do { cd $home; do $answer } | course normalize
    }

    # The json and csv lessons ask for text; parse it before comparing.
    let parsed = match $mode {
        "json" => (try { {ok: true, value: ($got | from json)} } catch { {ok: false} })
        "csv" => (try { {ok: true, value: ($got | from csv)} } catch { {ok: false} })
        _ => ({ok: true, value: $got})
    }
    if not $parsed.ok or (($mode in [json csv]) and ($got | describe) != "string") {
        print $"\n  (paint red --bold '✗ Not yet.') This lesson asks for ($mode | str uppercase) text; end your pipeline with (paint peach $'to ($mode)').\n"
        return
    }
    let value = $parsed.value
    let expected = $spec.expected

    let ok = if $mode == "unordered" {
        ($value | describe | str starts-with "table") and (($value | sort) == ($expected | sort))
    } else {
        $value == $expected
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
        print $"\n  (paint red --bold '✗ Not yet.') (paint sub 'Expected:')"
        print (course show $expected)
        print $"  (paint sub 'Your pipeline returned') (paint overlay ($value | describe))(paint sub ':')"
        print (course show $value)
        if ($value | describe) != ($expected | describe) {
            print $"  (paint yellow 'The types differ:') expected (paint peach ($expected | describe)), got (paint peach ($value | describe))."
        }
        # A one-column table holding exactly the expected list: `select`
        # where the lesson asks for `get` (a table vs. its values).
        let cols = (if ($value | describe | str starts-with "table") { $value | columns } else { [] })
        if ($expected | describe | str starts-with "list") and ($cols | length) == 1 and (($value | get $cols.0) == $expected) {
            print $"  (paint yellow 'Almost:') you returned a table with one column, (paint peach $cols.0). The lesson asks for a list: (paint peach $'get ($cols.0)') gives just the values."
        }
        print $"  (paint sub 'Stuck?') (paint peach $'lesson ($nr) --hint')\n"
    }
}

# Forget all progress, here and in the browser.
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
