A **struct** groups named fields into one type. Methods go in an `impl` block: their first parameter is `self`, borrowed as `&self` to read or `&mut self` to change. A function in `impl` without `self`, such as `new`, is called on the type: `Point::new(1, 2)`.

```rust
pub struct Point {
    pub x: i32,
    pub y: i32,
}

impl Point {
    pub fn new(x: i32, y: i32) -> Point {
        Point { x, y }
    }
    pub fn moved(&self, dx: i32) -> Point {
        Point { x: self.x + dx, y: self.y }
    }
}
```

An **enum** is a type that is one of several **variants**, and each variant can carry its own data:

```rust
pub enum Message {
    Quit,
    Move { x: i32, y: i32 },
    Write(String),
}
```

`match` takes a value apart by its variant. It must cover every variant (`_` matches anything else), so adding a variant later makes the compiler show you every place that needs to handle it.

```rust
fn describe(m: &Message) -> String {
    match m {
        Message::Quit => "quit".to_string(),
        Message::Move { x, y } => format!("move to {x},{y}"),
        Message::Write(text) => format!("write {text}"),
    }
}
```

`#[derive(Debug)]` above a type lets `{:?}` print it, and `PartialEq` lets `==` compare it: the tests use both.

## Assignment

In `src/lib.rs`:

- `Shape::area(&self) -> f64`: π·r² for a `Circle` (use `std::f64::consts::PI`), width × height for a `Rectangle`, and 0 for a `Point`.
- `Shape::name(&self) -> &'static str`: `"circle"`, `"rectangle"` or `"point"`.
- `Counter`: `Counter::new()` starts at 0, `increment(&mut self)` adds one, and `count(&self) -> u32` returns the count.
