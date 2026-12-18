# Writing Go lessons

Each lesson is a directory `lessons/<nn>-<slug>/` (two-digit number, the
lesson's id). `rootfs/opt/training/trainer.nu` reads them in the guest,
`scripts/build-site.nu` turns them into the page's lesson pane, and
`test-lessons.nu` checks them on the host.

```
lessons/03-functions/
  lesson.nuon     metadata (below)
  lesson.md       the explanation and the assignment (Markdown)
  starter/        what the learner starts with: go.mod and the .go files
  solution/       the same files, solved (all files of starter/, filled in)
  check/          what `check` uses, by kind (below)
```

## lesson.nuon

```nu
{
  title: "Functions and multiple results"
  files: ["calc.go"]          # the files the learner edits: editor tabs, in order
  run: "go build"             # optional: how to try it (default "go run .",
                              # or "go test" for kind tests); a package
                              # without main cannot `go run`
  hint: "One or two sentences that unblock, without giving the answer away. `code` allowed."
  check: { kind: "test" }     # test | output | tests
}
```

## Check kinds

- **test**: every file under `check/` is copied over the learner's files
  (keeping subdirectories) and `go test ./...` runs. All tests must pass.
  Name the file `course_check_test.go` so it does not clash with a test
  file the learner writes. Same package as the code under test.
- **output**: the program is built and run; its stdout must equal
  `check/expected.txt` (trailing spaces and the final newline ignored).
  `check/input.txt`, if present, is its stdin.
- **tests**: the learner writes the tests. `check/impl/` holds the
  correct implementation (copied over the learner's non-test files); the
  learner's tests must pass on it. Each `check/mutants/<name>/` holds a
  broken copy of the implementation file(s) plus an `ABOUT` file (one
  line, e.g. "Slugify keeps uppercase letters"); the learner's tests must
  fail on every mutant. `solution/` contains the implementation and a good
  test file.

## lesson.md

Markdown: paragraphs, `inline code`, **bold**, `-` bullets, fenced code
blocks (```go), and links. End with a `## Assignment` section: the trainer
prints only that section in the terminal; the page shows all of it.
Write for developers who know another language: say what is different in
Go and why, show short examples, mention the one or two gotchas that bite
people. 200–600 words before the assignment.

## Rules

- English, second person, plain and precise. No filler.
- `go 1.27` in every go.mod; module name from the slug without the
  number (`module functions`), but never a standard library import path
  (`module errors` or `module context` makes imports ambiguous: use
  `errorvalues`, `contexts`). The package name is a Go identifier
  (`slugify`, not `writing-tests`).
- `run` is typed into a Nushell shell: Nushell syntax (no `<`; use
  `open --raw access.log | go run .`).
- Standard library only, and only these packages (the image ships a
  prebuilt build cache for them; anything else compiles for minutes in
  the browser): `fmt strings strconv unicode unicode/utf8 errors math sort
  slices maps cmp iter bytes bufio io os time sync sync/atomic context
  encoding/json testing flag regexp log net/http net/http/httptest`.
- gofmt-clean (`build/host-go/bin/gofmt -l lessons/` prints nothing).
- Starter files compile (unless the lesson is about fixing a compile
  error) and fail the check; stubs return zero values, with a doc comment
  saying what the function must do.
- Hidden tests: descriptive `t.Errorf` messages in the form
  `Func(args) = got, want want` — the learner sees exactly these lines.
  Table-driven. Cover edge cases the assignment mentions, nothing it does
  not.
- The guest is slower than native (the toolchain and the tests run as
  WebAssembly; until v0.5.0 under an emulator, about 50x slower), a Go
  program in it has one thread (`GOOS=wasip1`), and the kernel one CPU: tests must not depend on wall-clock timing beyond generous
  bounds (use channels to synchronise; timeouts of at least 2 s where a
  test must wait), and a right solution's tests must finish in well under
  a second natively. A wrong one that would hang must fail within about
  5 s instead (a give-up timer), not run into `check`'s 180 s limit.
- Starter stubs must not make a hidden test panic (a panic shows as the
  test binary failing, not as a readable `want` line).
- `runtime` may be used in tests (e.g. `runtime.NumGoroutine` for leak
  checks): it is always built.
- Every lesson: `nu tracks/go/test-lessons.nu <nn>` passes.
