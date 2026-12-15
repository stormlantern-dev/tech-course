#!/usr/bin/env nu
# Test the trainer and every lesson on the host's nu:
#   - each lesson's reference solution passes `check`, piped into it and
#     as a closure
#   - a wrong answer, a missing custom command and non-text output for the
#     json/csv lessons are reported as "Not yet"
#   - a failing pipeline shows Nushell's own error, labels included
#   - `lesson` renders every lesson without errors
#
#   nu tracks/nushell/test-lessons.nu
#
# The host's nu should match the image's (image/pins.nuon).

def main [] {
    let root = ($env.FILE_PWD | path dirname | path dirname)
    let training = ($root | path join tracks nushell rootfs opt training)
    let home = ($root | path join tracks nushell rootfs home user)
    let state = (mktemp --directory)
    let trainer = ($training | path join trainer.nu)

    let run = {|code: string|
        # From the home directory, where the learner starts: piped answers
        # run where they are typed.
        with-env { TRAINING_DIR: $training, HOME: $home, COURSE_STATE: $state, NO_COLOR: "1" } {
            cd $home
            ^$nu.current-exe --no-config-file --commands $"source '($trainer)'; ($code)" | complete
        }
    }

    # Any parser warning (a deprecated command, say) is a failure.
    let warm = (do $run "lesson")
    if ($warm.stderr | str contains "Warning") {
        print -e $warm.stderr
        exit 1
    }

    let pinned = (open ($root | path join image pins.nuon) | get nushell.version)
    if (version | get version) != $pinned {
        print -e $"warning: host nu (version | get version), image has ($pinned)"
    }

    mut failures = []
    let lessons = (open ($training | path join lessons.nuon))

    for l in $lessons {
        let setup = ($l.setup? | default "")
        for form in [$"($l.solution) | check ($l.id)", $"check ($l.id) { ($l.solution) }"] {
            let r = (do $run $"($setup)\n($form)")
            if $r.exit_code != 0 or not ($r.stdout | str contains "Correct") {
                $failures = ($failures | append $"lesson ($l.id) solution, ($form): ($r.stdout)($r.stderr)")
            }
        }
        let shown = (do $run $"lesson ($l.id); lesson ($l.id) --hint; lesson ($l.id) --solution")
        if $shown.exit_code != 0 or not ($shown.stdout | str contains $l.title) {
            $failures = ($failures | append $"lesson ($l.id) lesson: ($shown.stderr)")
        }
    }

    let negatives = [
        [name, code, expect];
        ["wrong value", "7 | check 1", "Not yet"]
        ["wrong value, closure", "check 1 { 7 }", "Not yet"]
        ["wrong type", "'8' | check 1", "types differ"]
        ["nothing piped", "check 1", "Nothing to check"]
        ["failing pipeline", "open data/nope.csv | check 1", "nope.csv"]
        ["failing pipeline, closure", "check 1 { open data/nope.csv }", "nope.csv"]
        ["error labels kept", "def by-language [lang: string] { $in | where lang == $lang | get name }\nopen data/services.csv | by-language Go | check 11", "did you mean 'language'?"]
        ["error labels kept, closure", "def by-language [lang: string] { $in | where lang == $lang | get name }\ncheck 11 { open data/services.csv | by-language Go }", "did you mean 'language'?"]
        ["error while streaming", "[1 2] | each {|x| if $x == 2 { error make {msg: 'boom in each'} } else { $x } } | check 1", "boom in each"]
        ["missing command", "[] | check 10", "Define the command"]
        ["json not text", "open data/services.csv | into bool healthy | where not healthy | select name owner | check 8", "JSON"]
        ["csv not text", "open data/requests.json | check 9", "CSV"]
        ["unordered order-free", "[[owner replicas]; [team-red 6] [team-blue 10] [team-green 4]] | check 6", "Correct"]
        ["unknown lesson", "lesson 99", "no lesson 99"]
        ["range is a list", "1..3 | check 3", "Not yet"]
        ["select for get", "open data/services.csv | sort-by replicas --reverse | first 3 | select name | check 4", "get name"]
        ["select for get, own command", "def slow-requests [ms: int] { open data/requests.json | where ms > $ms | select path }\nslow-requests 300 | check 10", "get path"]
    ]
    for n in $negatives {
        let r = (do $run $n.code)
        let out = $"($r.stdout)($r.stderr)"
        if not ($out | str contains $n.expect) {
            $failures = ($failures | append $"($n.name): expected '($n.expect)' in: ($out)")
        }
    }

    let progress = (do $run "lesson")
    if not ($progress.stdout | str contains $"($lessons | length) of ($lessons | length) done") {
        $failures = ($failures | append $"progress: ($progress.stdout)")
    }

    rm -rf $state
    if ($failures | is-empty) {
        print $"ok: ($lessons | length) lessons, ($negatives | length) negative cases"
    } else {
        $failures | each {|f| print -e $"FAIL ($f)" }
        exit 1
    }
}
