A **struct** is a type with named fields. It holds data only; its functions go in a separate `impl` block.

```rust
#[derive(Debug, Clone, PartialEq)]
pub struct Point {
    pub x: i32,
    pub y: i32,
}
```

Fields are **private** unless marked `pub`: code outside the module that defines the struct (here, outside your crate) cannot read them, set them, or build the struct with a literal. The tests are another crate, so they can read `p.x` only because `x` is `pub`. A struct with private fields can still be `pub`; others then use it only through the functions you give it.

You build a value with a **struct literal** that names every field. When a variable has the same name as a field, you write it once (the **field init shorthand**), and `..other` takes the fields you did not name from another value:

```rust
let x = 1;
let p = Point { x, y: 2 };   // the same as Point { x: x, y: 2 }
let q = Point { y: 5, ..p }; // x comes from p
```

`..p` moves the fields it takes out of `p`; these are `i32`s, which are `Copy`, so `p` stays usable.

Functions for a type go in an `impl` block:

```rust
impl Point {
    pub fn new(x: i32, y: i32) -> Self {
        Self { x, y }
    }

    pub fn sum(&self) -> i32 {
        self.x + self.y
    }

    pub fn shift(&mut self, dx: i32) {
        self.x += dx;
    }

    pub fn flipped(self) -> Point {
        Point { x: self.y, y: self.x }
    }
}
```

- `Self` is the type the `impl` is for, here `Point`.
- A function without `self`, like `new`, is an **associated function**. You call it on the type: `Point::new(1, 2)`. `new` is a convention, not a keyword; Rust has no constructors.
- A **method** has `self` first and is called with a dot: `p.sum()`. The first parameter says how it gets the value: `&self` borrows it to read, `&mut self` borrows it to change (so `p` must be `let mut p`), and `self` takes it by value: the method **consumes** it, and after `p.flipped()` you cannot use `p` again (unless the type is `Copy`).
- You do not write `&` or `&mut` at the call: `p.shift(3)` borrows `p` for you.

`#[derive(...)]` above a type asks the compiler to write some standard trait implementations for you:

- `Debug`: `{:?}` prints the value, `Point { x: 1, y: 2 }`, and `{:#?}` prints it over several indented lines. `assert_eq!` needs it to show the two values when they differ.
- `Clone`: `.clone()` gives an independent copy (lesson 5).
- `PartialEq`: `==` and `!=`, comparing field by field. Without it, `p == q` does not compile.

A derive only works when every field supports it: deriving `Clone` for a struct with a field that is not `Clone` is a compile error.

## Assignment

In `src/lib.rs`, `Rectangle` and `Counter` are defined for you. Write their methods:

- `Rectangle::new(width: f64, height: f64) -> Self` returns a rectangle with those sides.
- `area(&self) -> f64` returns width × height.
- `can_hold(&self, other: &Rectangle) -> bool` is true when `self` is strictly wider **and** strictly taller than `other`. A rectangle cannot hold one of the same width.
- `scaled(self, factor: f64) -> Rectangle` returns a rectangle with both sides multiplied by `factor`. It takes `self` by value: the rectangle it is called on is used up.
- `Counter::new()` starts at 0, `increment(&mut self)` adds one, and `count(&self) -> u32` returns the count so far.
