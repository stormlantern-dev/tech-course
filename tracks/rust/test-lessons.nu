#!/usr/bin/env nu
# Test the Rust trainer and every Rust lesson on the host:
#   - each lesson's solution passes `check`
#   - its starter does not (a lesson that passes untouched teaches nothing),
#     and it compiles (a learner starts from code that builds)
#   - the solution has no clippy warnings
#   - `lesson <nr>`, --hint and --solution render without errors
#   - every lesson has the files it names, a `## Assignment`, and
#     rustfmt-clean starter and solution files
#
#   nu tracks/rust/test-lessons.nu            # all lessons
#   nu tracks/rust/test-lessons.nu 3 7        # only these
#
# Uses the host's cargo (stable is enough: RUSTC_BOOTSTRAP lets the
# trainer's `-Z unstable-options --format json` through, which the guest's
# nightly takes as it is). The guest's rustc is newer than most hosts', so
# keep lessons to features that are stable on both. Crates (rand, serde,
# serde_json) come from the host's registry; the guest has them vendored.

def main [...only: int] {
    let root = ($env.FILE_PWD | path dirname | path dirname)
    let track = ($root | path join tracks rust)
    let training = ($track | path join rootfs opt training)
    let trainer = ($training | path join trainer.nu)
    # The trainer reads lessons from TRAINING_DIR/lessons; in the image they
    # are copied there, here they are linked.
    let tdir = (mktemp --directory)
    cp $trainer $tdir
    ^ln -s ($track | path join lessons) ($tdir | path join lessons)
    # One target directory for every run: dependencies build once.
    let target = ($root | path join build host-rust-target)
    mkdir $target
    let cenv = { CARGO_TARGET_DIR: $target, RUSTC_BOOTSTRAP: "1", CARGO_TERM_COLOR: "never" }

    let run = {|work: path, code: string|
        let state = (mktemp --directory)
        let r = (with-env ({ TRAINING_DIR: $tdir, COURSE_WORK: $work, COURSE_STATE: $state, NO_COLOR: "1" } | merge $cenv) {
            ^$nu.current-exe --no-config-file --commands $"source '($tdir)/trainer.nu'; ($code)" | complete
        })
        rm -rf $state
        $r
    }

    mut failures = []
    let lessons = (ls ($track | path join lessons) | where type == dir | get name | sort)
    for d in $lessons {
        let slug = ($d | path basename)
        let id = ($slug | split row "-" | first | into int)
        if not ($only | is-empty) and not ($id in $only) { continue }
        let meta = (open ($d | path join lesson.nuon))
        for f in $meta.files {
            for side in [starter solution] {
                if not ($d | path join $side $f | path exists) { $failures = ($failures | append $"($slug): ($side)/($f) missing") }
            }
        }
        if not (open --raw ($d | path join lesson.md) | str contains "## Assignment") {
            $failures = ($failures | append $"($slug): lesson.md has no '## Assignment'")
        }
        # The learner's files; the hidden checks may be wider.
        let rs = ([starter solution] | each {|side| glob ($d | path join $side "**" "*.rs") } | flatten)
        let fmt = (^rustfmt --edition 2024 --check ...$rs | complete)
        if $fmt.exit_code != 0 { $failures = ($failures | append $"($slug): not rustfmt-clean: ($fmt.stdout | str substring 0..400)") }

        # The solution passes.
        let work = (mktemp --directory)
        mkdir ($work | path join $slug)
        cp -r ...(glob ($d | path join solution "*")) ($work | path join $slug)
        let t0 = (date now)
        let good = (do $run $work $"check ($id)")
        let secs = ((date now) - $t0 | into int) / 1e9 | math round --precision 1
        if not ($good.stdout | str contains "Correct") {
            $failures = ($failures | append $"($slug) solution: ($good.stdout)($good.stderr)")
        }
        rm -rf $work

        # No clippy warnings in the solution (the course ships clippy).
        let tmp = (mktemp --directory)
        cp -r ...(glob ($d | path join solution "*")) $tmp
        # lesson.nuon's clippy_allow: lints whose fix the learner has not
        # been taught yet (`is_multiple_of` in lesson 3, say).
        let allow = ($meta.clippy_allow? | default [] | each {|l| [-A $"clippy::($l)"] } | flatten)
        let c = (with-env $cenv { cd $tmp; ^cargo clippy --quiet --all-targets -- -D warnings ...$allow | complete })
        if $c.exit_code != 0 { $failures = ($failures | append $"($slug) solution has clippy warnings: ($c.stderr | str substring 0..600)") }
        rm -rf $tmp

        # The starter compiles.
        let tmp = (mktemp --directory)
        cp -r ...(glob ($d | path join starter "*")) $tmp
        let b = (with-env $cenv { cd $tmp; ^cargo build --quiet | complete })
        if $b.exit_code != 0 { $failures = ($failures | append $"($slug) starter does not build: ($b.stderr)") }
        rm -rf $tmp

        # The starter does not pass.
        let work = (mktemp --directory)
        let bad = (do $run $work $"lesson ($id) | ignore; check ($id)")
        if ($bad.stdout | str contains "Correct") or $bad.exit_code != 0 {
            $failures = ($failures | append $"($slug) starter: should fail cleanly: ($bad.stdout)($bad.stderr)")
        }
        let shown = (do $run $work $"lesson ($id) --hint; lesson ($id) --solution; lesson")
        if $shown.exit_code != 0 { $failures = ($failures | append $"($slug) lesson: ($shown.stderr)") }
        rm -rf $work
        print $"($slug): (if ($failures | where ($it | str starts-with $slug) | is-empty) { 'ok' } else { 'FAIL' }) \(solution ($secs)s\)"
    }

    rm -rf $tdir
    if ($failures | is-empty) {
        print "ok"
    } else {
        $failures | each {|f| print -e $"FAIL ($f)" }
        exit 1
    }
}
