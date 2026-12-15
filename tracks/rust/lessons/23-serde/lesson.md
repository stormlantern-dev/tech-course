In lesson 7 you put `#[derive(Debug, Clone, PartialEq)]` above a struct, and in lesson 16 you wrote trait impls by hand. A **derive** writes such an impl for you, from the type's fields. For the standard library's traits (`Debug`, `Clone`, `PartialEq`, `Default`, `Hash`, …) the derives are built into the compiler. Other crates can bring their own: a **procedural macro** is a small Rust program that the compiler runs while it compiles yours, and that writes code for it.

The `serde` crate uses that for data formats. `serde` itself defines two traits, `Serialize` and `Deserialize`, and derive macros for them; a format crate such as `serde_json` then turns any type with those traits into JSON and back:

```rust
use serde::{Deserialize, Serialize};

#[derive(Debug, Serialize, Deserialize)]
struct Point {
    x: i32,
    y: i32,
}

let json = serde_json::to_string(&Point { x: 1, y: 2 }).expect("a Point always serializes");
// {"x":1,"y":2}
let p: Point = serde_json::from_str(&json)?; // inside a function returning Result
```

- The fields come out in the order they are declared. Reading accepts them in any order and ignores fields the type does not have.
- The field types need the traits too. `String`, numbers, `bool`, `Vec<T>` and `Option<T>` have them already: a `Vec` becomes a JSON array, and an `Option` is the value or `null`. A missing field is an error, except for an `Option`, which then reads as `None`.
- `from_str` is generic: like `parse` (lesson 11), it needs to know the type to build, from an annotation or from your function's return type.
- Both return a `Result` with `serde_json::Error`. `to_string` fails only for types JSON cannot express (a map with tuples as keys, say: JSON keys are strings, and serde_json writes only strings, numbers and `bool`s as keys), so for a plain struct `expect` with the reason is fine. Reading text can always fail, so `from_str`'s error goes back to the caller.

This package already depends on `serde` (with its `derive` feature, which turns the derive macros on) and `serde_json`: see `Cargo.toml`. They are among the crates the system has (lesson 22). The first build takes about half a minute, because the compiler builds serde and runs its derive macro, all in your tab.

## Assignment

In `src/lib.rs`:

- Derive `Serialize` and `Deserialize` for `Lesson`, next to `Debug` and `PartialEq`.
- `to_json(lesson: &Lesson) -> String` returns the lesson as JSON, e.g. `{"title":"Hello","minutes":10,"done":true,"tags":["intro"],"note":null}`.
- `from_json(text: &str) -> Result<Lesson, serde_json::Error>` reads a lesson from JSON. A lesson without a `note` has `None`.
- `total_minutes(text: &str) -> Result<u32, serde_json::Error>` reads a JSON array of lessons and returns the sum of their minutes.
