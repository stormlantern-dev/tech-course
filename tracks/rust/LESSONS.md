# Writing Rust lessons

Each lesson is a directory `lessons/<nn>-<slug>/` (two-digit number, the
lesson's id). `rootfs/opt/training/trainer.nu` reads them in the guest,
`scripts/build-site.nu` turns them into the page's lesson pane, and
`test-lessons.nu` checks them on the host.

```
lessons/03-control-flow/
  lesson.nuon     metadata (below)
  lesson.md       the explanation and the assignment (Markdown)
  starter/        what the learner starts with: Cargo.toml and src/
  solution/       the same files, solved (all files of starter/, filled in)
  check/          what `check` uses, by kind (below)
```

## lesson.nuon

```nu
{
  title: "Control flow"
  files: ["src/lib.rs"]       # the files the learner edits: editor tabs, in order
  run: "cargo build"          # how to try it: a library has no main to `cargo run`;
                              # "cargo test" for kind tests (default "cargo run")
  hint: "One or two sentences that unblock, without giving the answer away. `code` allowed."
  check: { kind: "test" }     # test | output | tests
  clippy_allow: ["manual_swap"]  # optional: clippy lints the solution may
                              # trigger because their fix is not taught yet
}
```

## Check kinds

- **test**: `check/course_check.rs` is added to a copy of the learner's
  package as `tests/course_check.rs` and run with `cargo test --test
  course_check`. Every test must pass. The tests use the package as a crate
  (`use <package>::*;`), so what they call must be `pub`.
- **output**: the program is built and run; its stdout must equal
  `check/expected.txt` (trailing spaces and the final newline ignored).
  `check/input.txt`, if present, is its stdin.
- **tests**: the learner writes the tests, in `tests/`. `check/impl/` holds
  the correct code (copied over the learner's files, keeping
  subdirectories); the learner's tests must pass on it. Each
  `check/mutants/<name>/` holds a broken copy of the code file(s) plus an
  `ABOUT` file (one line, e.g. "slugify keeps uppercase letters"); the
  learner's tests must fail on every mutant. `solution/` contains the code
  and a good test file.

## lesson.md

Markdown: paragraphs, `inline code`, **bold**, `-` bullets, fenced code
blocks (```rust), and links. End with a `## Assignment` section: the trainer
prints only that section in the terminal; the page shows all of it.
Write for developers who know another language (the reader we test with is
a Java/Kotlin/Python backend developer): say what is different in Rust and
why, show short examples, mention the one or two gotchas that bite people.
200–600 words before the assignment.

## Rules

- **Nothing before it is taught.** Every language feature, standard
  library item (type, method, macro, trait) and syntax that the learner
  needs, sees in the starter, or is given by the hint must be introduced in
  this lesson's text or an earlier one: see the ledger below. The hidden
  tests may use anything, but their failure messages may not need it to be
  understood. A hint that reveals an untaught method is a bug, not a hint.
- English, second person, plain and precise. No filler. Claims about Rust
  must be exact (what `Copy` means, what `?` does, which derives are built
  in); simplify by leaving out, never by saying something false.
- `edition = "2024"` in every Cargo.toml; the package name is the slug
  without the number (`name = "control_flow"` is fine as `control-flow`;
  the crate is then `control_flow`), never a name the standard library
  uses (`std`, `core`, `alloc`, `test`, `proc_macro`).
- Standard library only, except lessons 22 (rand) and 23 (serde,
  serde_json): those are the only crates the guest has (vendored, no
  network).
- Starter files compile (unless the lesson is about a compile error) and
  fail the check; stubs are `todo!()`, with a `///` doc comment saying what
  the function must do. Starter stubs must not make a hidden test hang.
- Hidden tests: one `#[test]` per behaviour, with a message in the form
  `func(args) = got, want want` where `assert_eq!`'s left/right would be
  unclear. Cover the edge cases the assignment mentions, nothing it does not.
- The guest is slow (Rust compiled to wasm, one CPU): a right solution's
  tests must finish in well under a second natively. No timing-dependent
  tests.
- rustfmt-clean starter and solution (`test-lessons.nu` checks), and no
  clippy warnings in the solution. The solution is what `lesson <nr>
  --solution` shows, so write it the way the lesson teaches; when clippy
  wants something not taught yet, list that lint in `clippy_allow`
  instead of bending the code around it.
- Every lesson: `nu tracks/rust/test-lessons.nu <nn>` passes.

## The ledger: what each lesson introduces

A lesson may use what its own row and every earlier row introduce. Items
in *italics* are only mentioned there; the lesson named in brackets teaches
them properly.

| # | Lesson | Introduces |
|---|---|---|
| 1 | Hello, Rust | `fn main`, `println!` with a literal, macros (`!`), statements and `;`, blocks, `Cargo.toml` (name, version, edition), `cargo run` |
| 2 | Variables, types and functions | `let`, `mut`, shadowing, type annotations and inference, `i32` `i64` `u8` `u32` `u64` `usize` `f64` `bool`, arithmetic `+ - * / %`, integer division truncates, float literals need `.0`, `as` (and that it does not check: an `i32` holding 300 `as u8` is 44; a literal `300 as u8` does not compile), `fn`, parameters, `->`, the tail expression as value, `const`, `//` and `///` comments, *`&str` (a string literal) vs `String` [10]*, `format!` and `println!` with `{name}` (names only) and `{}` with arguments, `pub` (visible outside the crate; the tests are another crate), library crate `src/lib.rs`, `cargo build`, `todo!()`, warnings about unused parameters in a stub |
| 3 | Control flow | `if`/`else if`/`else` (also as an expression), comparison `== != < > <= >=`, `&& \|\| !`, `while`, `loop` and `break` (with a value), `for` over ranges `a..b` and `a..=b`, `continue`, `return` (early), the unit type `()` and the empty block `{}`, a literal is a `&str`: `String::from` and `.to_string()` make a `String` (*why there are two string types [5]*) |
| 4 | Tuples and arrays | tuples `(i32, bool)`, `.0`, destructuring `let (a, b) = t;`, returning a tuple, arrays `[i32; 5]`, `[0; 5]`, indexing `a[i]` (a `usize`; out of range panics), `.len()` on arrays, `for x in a`, `_` in a pattern, *panic: the program stops with a message [11]* |
| 5 | Ownership and borrowing | owner, scope and drop, move (assignment, call), `String` owns its text (`String::from` and `.to_string()` from lesson 3), `.clone()`, `Copy` (numbers, `bool`, `char`, tuples and arrays of `Copy` values; about the type, not its size), references `&T`, borrowing in calls, `&mut T` and the one-mutable-borrow rule (while it is in use), `*` to reach the value, deref coercion (`&String` where `&str` is wanted, so take `&str`), `String::push_str`, `.len()` (bytes) on `String`/`&str`, `to_uppercase`, `+` on `String` (consumes the left side) |
| 6 | Vectors and slices | `Vec<T>`, `Vec::new()`, `vec![...]`, `push`, `len`, `is_empty`, indexing `v[i]`, `contains(&x)`, `for x in &v` (references), `for x in &mut v` with `*x`, `for x in v` (moves), slices `&[T]` as parameters, `&v[a..b]`, `&v[a..]`, `&Vec<T>` coerces to `&[T]`, `&mut [T]` |
| 7 | Structs and methods | `struct`, fields (private by default, `pub`), struct literals, field init shorthand, `..other` update syntax, `impl`, associated functions (`new`), `Self`, methods with `&self`, `&mut self`, `self` (consumes), `#[derive(Debug)]`, `{:?}` and `{:#?}`, `#[derive(Clone, PartialEq)]` and `==` |
| 8 | Enums and match | `enum` with unit, tuple and struct variants, `match` (exhaustive), `_` (and `_ => {}`), `..` in patterns, `\|` alternatives, ranges in patterns `1..=9`, guards `if`, matching on `&self` binds references (`*radius`), `&'static str` (literals live for the whole program; more in [18]), `std::f64::consts::PI` (a path) |
| 9 | Option | `Option<T>`, `Some`, `None`, `match` on it, `if let`, `let ... else`, `unwrap_or`, `unwrap` and `expect` (panic on `None`), `map` (with *a closure, in one sentence [12]*), `copied`, `?` on `Option` in a function returning `Option`, slice/Vec methods that return one: `first`, `last`, `get`, `pop` |
| 10 | Strings | `String` vs `&str` in full, UTF-8, `len` (bytes) vs `chars().count()`, no `s[i]`, `&s[a..b]` (byte offsets, panics off a char boundary), `char` and its methods (`is_alphabetic`, `is_ascii_digit`, `is_whitespace`, `to_ascii_lowercase`, `to_ascii_uppercase`), `for c in s.chars()`, `String::new`, `push(char)`, `trim`, `is_empty`, `split_whitespace` and `split(..)` in a `for` loop, `contains`, `starts_with`, `ends_with`, `find` (`Option<usize>`; a pattern is a `&str`, a `char` or a function such as `char::is_whitespace`), `replace`, `to_lowercase`, `split_once` (`Option`), formatting: `{:?}`, width and alignment `{:>8}` `{:<8}` `{:^8}`, zero padding `{:02}`, precision `{:.2}` |
| 11 | Result and ? | `Result<T, E>`, `Ok`, `Err`, `match` on it, `parse` with a type annotation or turbofish `parse::<u32>()`, `map_err`, `?` (returns `Err(From::from(e))`), `ok_or`/`ok_or_else` (Option to Result), `unwrap`/`expect` on `Result`, panics named and when they are fine, `String` as a simple error type, `is_ok`/`is_err`, `Result<(), E>` and `Ok(())` |
| 12 | Closures and iterators | closures `\|x\| x + 1`, with a block, capturing variables, `move`, `Iterator` and `next`, `iter`, `iter_mut`, `into_iter`, what `for` does, adapters `map` `filter` `enumerate` `zip` `rev` `take` `skip` `chars().rev()`, consumers `sum` `count` `max` `min` `any` `all` `find` `position` `collect` (target by annotation or `::<Vec<_>>`, also into `String`), `\|&x\|` patterns, `copied`/`cloned`, laziness, `max_by_key`/`min_by_key` (ties: last / first), ranges as iterators `(0..n).map(..)` |
| 13 | HashMap and HashSet | `use std::collections::{HashMap, HashSet}`, `new`, `insert`, `get` (`Option<&V>`), `contains_key`, `remove`, `len`, `entry(k).or_insert(v)` and `*e += 1`, `or_default` (*`Default` [16]*), iteration order is not defined, `keys`/`values`, iterating `(k, v)`, `iter`/`into_iter` on a map, collecting pairs into a map, `HashSet` `insert` (returns `bool`) and `contains`, keys need `Eq + Hash` (*derive [16]*) |
| 14 | Sorting and comparing | `sort`, `sort_unstable`, `sort_by_key`, `sort_by` with `cmp`, `std::cmp::Ordering`, `reverse`, `then`/`then_with`, `std::cmp::Reverse`, floats: `total_cmp` (why `f64` is not `Ord`), `#[derive(PartialOrd, Ord, PartialEq, Eq)]` compares fields in order, `dedup`, `truncate`, `to_vec` |
| 15 | Modules and tests | `mod` inline and in a file (`src/text.rs`), `pub`, `use`, `crate::`, `super::`, `pub use`, paths from another crate `<package>::module::item`, `#[test]`, `#[cfg(test)] mod tests` with `use super::*`, integration tests in `tests/`, `assert!`, `assert_eq!`, `assert_ne!`, custom messages, `#[should_panic]`, `cargo test`, `cargo test <filter>` |
| 16 | Traits | `trait` definitions, `impl Trait for Type`, default methods, `std::fmt::Display` (`fmt`, `write!`, `Formatter`, `fmt::Result`) and the `to_string` it gives, `Default` (derive and impl), `From`/`Into`, derive `Hash` and `Eq` (HashMap keys), the orphan rule |
| 17 | Generics | generic functions `<T>`, trait bounds `T: PartialOrd + Copy`, `where`, generic structs and `impl<T>`, `impl Trait` in argument and return position, trait objects `dyn Trait`, `Box<dyn Trait>` (a value on the heap, more in [20]), `&dyn Trait`, static vs dynamic dispatch |
| 18 | Lifetimes | why returned references need a source, elision rules, explicit `'a` on functions, structs that hold references (`struct Words<'a>`), `impl<'a>`, `'static` again, returning `String` instead when ownership is simpler |
| 19 | Custom error types | an error `enum`, `Display` for it, `std::error::Error`, `impl From<ParseIntError> for MyError` so `?` converts, `std::num::ParseIntError`, `Box<dyn Error>` and `?`, `main` returning `Result<(), Box<dyn Error>>`, `str::lines` |
| 20 | Smart pointers | `Box<T>` and recursive types, `Rc<T>`, `Rc::clone`, `Rc::strong_count`, `RefCell<T>`, `borrow`/`borrow_mut` (checked at run time, panics), `Rc<RefCell<T>>`, `type` aliases, `drop(x)` |
| 21 | Threads and channels | `std::thread::spawn`, `JoinHandle::join`, `move` closures, `thread::scope`, `std::sync::mpsc` (`channel`, `send`, `recv`, iterating the receiver, dropping the sender), `Arc`, `Mutex`, `lock().unwrap()`, `Send` in one sentence, slice `chunks`, `div_ceil` |
| 22 | Crates: rolling dice with rand | crates and crates.io, `[dependencies]`, version requirements, `Cargo.lock`, `cargo add`, the vendored crates, paths into a crate, `use`, a package with `src/lib.rs` and `src/main.rs` (`<package>::item` from main), `rand::random_range` |
| 23 | Derive and serde | derive macros (built in for std traits; serde's are procedural macros), `serde::{Serialize, Deserialize}`, `serde_json::to_string`/`from_str`, the `derive` feature, `Vec<T>` and `Option<T>` fields |
| 24 | Final assignment: a log report | `strip_suffix`, `writeln!`; otherwise what came before: parsing, `Result`, a custom error, `HashMap`, sorting with a tie-break, `Display` |
