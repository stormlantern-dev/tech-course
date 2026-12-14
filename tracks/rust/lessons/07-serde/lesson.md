A **trait** names behaviour that types can have. `Display` (print with `{}`), `Clone`, `PartialEq` (compare with `==`) and `Iterator` are traits from the standard library. A type gets a trait with an `impl` block:

```rust
use std::fmt;

impl fmt::Display for Point {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "({}, {})", self.x, self.y)
    }
}
```

A generic function can then accept any type that has the trait: `fn show<T: fmt::Display>(v: T)`.

Many traits can be **derived**: `#[derive(...)]` writes the `impl` for you, from the type's fields. That is done by a **procedural macro**, a small Rust program that the compiler runs while it compiles yours. You used `#[derive(Debug, PartialEq)]` in lesson 4.

The `serde` crate does this for data formats. `#[derive(Serialize, Deserialize)]` makes a type convertible, and `serde_json` turns it into JSON and back:

```rust
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize)]
struct Point { x: i32, y: i32 }

let json = serde_json::to_string(&Point { x: 1, y: 2 }).unwrap(); // {"x":1,"y":2}
let p: Point = serde_json::from_str(&json).unwrap();
```

The fields come out in the order they are declared. This package already depends on `serde` (with its `derive` feature) and `serde_json`: see `Cargo.toml`. The first build takes about half a minute, because the compiler builds serde and runs its derive macro, all in your tab.

## Assignment

In `src/lib.rs`:

- Derive `Serialize` and `Deserialize` for `Lesson`, next to `Debug` and `PartialEq`.
- `to_json(lesson: &Lesson) -> String` returns the lesson as JSON, e.g. `{"title":"Hello","minutes":10,"done":true}`.
- `from_json(text: &str) -> Result<Lesson, serde_json::Error>` reads a lesson from JSON.
