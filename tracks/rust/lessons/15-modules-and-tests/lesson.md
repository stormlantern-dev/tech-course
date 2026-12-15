A crate is divided into **modules**. `mod name { ... }` declares one inline; `mod name;` without a body tells the compiler to read its contents from `src/name.rs`. Everything in a module is private to that module and the modules inside it, unless it is marked `pub`:

```rust
// src/lib.rs
pub mod text; // the contents are in src/text.rs

mod math { // inline, and private to this crate
    pub fn double(x: i32) -> i32 {
        x * 2
    }
}

pub fn quadruple(x: i32) -> i32 {
    math::double(math::double(x))
}
```

A **path** names an item: `crate::math::double` starts at the crate's root (`src/lib.rs`), `super::double` at the parent module. `use` brings a path into scope, so that the last name is enough: after `use crate::math::double;` you call `double(2)`. `pub use text::slugify;` in `src/lib.rs` also **re-exports** it: other crates can then write `slugs::slugify` as well as `slugs::text::slugify`. From another crate, a path starts with the crate's name, which is the package name (`slugs`).

## Tests

A test is a function marked `#[test]`. It passes if it returns, and fails if it panics. Three macros panic with a useful message:

- `assert!(cond)` fails when `cond` is false.
- `assert_eq!(left, right)` fails when they differ, and prints both (they must support `==` and `{:?}`).
- `assert_ne!(left, right)` fails when they are equal.

After the values, each takes an optional message with format arguments: `assert!(n > 0, "n was {}", n)`. Adding `#[should_panic]` under `#[test]` turns a test around: it passes only if the code panics.

**Unit tests** live next to the code, in a module that is only compiled for tests:

```rust
// at the end of src/lib.rs
#[cfg(test)]
mod tests {
    use super::*; // everything in the parent module, private items too

    #[test]
    fn doubles() {
        assert_eq!(math::double(2), 4);
    }

    #[test]
    #[should_panic]
    fn empty_vec_has_no_first() {
        let v: Vec<i32> = Vec::new();
        v.first().unwrap();
    }
}
```

`#[cfg(test)]` means "only when building the tests", so test code never ends up in your library. The `tests` module is a child of the code it tests, so it can reach private items such as `math`.

**Integration tests** live in a `tests/` directory next to `src/`. Each file there is compiled as its own crate that uses yours from outside, like any other user: only `pub` items, through paths that start with the crate's name, and no `#[cfg(test)]` needed.

```rust
// tests/slugify.rs
use slugs::text::slugify;

#[test]
fn keeps_a_plain_word() {
    assert_eq!(slugify("hello"), "hello");
}
```

`cargo test` builds and runs all of them, unit tests and every file in `tests/`. `cargo test plain` runs only the tests whose name contains `plain`.

## What makes a test good

A test is only useful if it **fails when the code is wrong**. A test that checks nothing passes on every bug. This lesson's check measures that: it runs your tests on the correct `slugify` (they must all pass), and then on four copies with a planted bug, called **mutants**; each must make at least one of your tests fail. Think in rules, not examples: for each rule, which input would expose code that ignores it? Edges matter most: the start and end of the input, runs of the same character, the empty string.

## Assignment

`src/text.rs` holds a finished, correct `slugify(s: &str) -> String`, and `src/lib.rs` makes the module public with `pub mod text;`. Its rules:

- ASCII letters and digits are kept; uppercase letters become lowercase.
- Every run of other characters (spaces, punctuation, non-ASCII letters such as `é`) becomes a single `-`.
- The result never starts or ends with `-`.

So `slugify("Hello, World!")` is `"hello-world"`.

Write integration tests in `tests/slugify.rs`. The starter has one test: it passes, but it catches none of the four planted bugs. Add tests, one per rule, until `check` reports every bug caught. Run `cargo test` first to see your tests pass on the real code. Only the tests count: `check` puts the original `src/` back before it runs them, so import `slugify` by the path the starter uses, `slugs::text::slugify`. A `pub use` you add to `src/lib.rs` is gone when `check` runs, and tests that rely on it would not compile.
