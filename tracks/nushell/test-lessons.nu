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

    let negatives = (open ($root | path join tracks nushell check-cases.nuon))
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
