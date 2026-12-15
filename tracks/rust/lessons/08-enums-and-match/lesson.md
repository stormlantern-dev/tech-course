An **enum** is a type whose value is exactly one of several **variants**. Unlike a Java enum, each variant can carry its own data, in one of three shapes:

```rust
#[derive(Debug, PartialEq)]
pub enum Message {
    Quit,                    // unit variant: no data
    Write(String),           // tuple variant: fields by position
    Move { x: i32, y: i32 }, // struct variant: named fields
}

let m = Message::Move { x: 1, y: 2 };
let w = Message::Write(String::from("hi"));
```

`match` compares a value against **patterns**, top to bottom, and runs the first arm that fits. Patterns take the variant apart and bind its data to names:

```rust
fn describe(m: &Message) -> String {
    match m {
        Message::Quit => String::from("quit"),
        Message::Write(text) => format!("write {text}"),
        Message::Move { x: 0, .. } => String::from("move along the y axis"),
        Message::Move { x, y } => format!("move to {x},{y}"),
    }
}
```

A `match` must be **exhaustive**: every possible value must fit some arm, or the program does not compile (error E0004, naming the missing pattern). When you add a variant later, the compiler lists every `match` that has to handle it. `_` matches anything without binding it, so a last arm `_ => ...` covers the rest. An arm whose job is to do nothing is written `_ => {}`: an empty block, of type `()` (lesson 3). `..` in a variant's pattern skips the fields you do not need: `Message::Move { .. }`.

`match` is an expression: its value is the value of the arm that ran, so every arm must have the same type.

Patterns work on numbers, `char`s and `bool`s too:

```rust
match n {
    0 => "none",
    1 | 2 => "a few",       // | : either pattern
    3..=9 => "several",     // an inclusive range
    x if x % 2 == 0 => "many, even", // a guard: an extra condition
    _ => "many, odd",
}
```

A **guard** (`if` after the pattern) only lets the arm run when its condition is true. The compiler does not look into guards to check exhaustiveness, so a match with guards usually still needs a `_` arm.

**Matching on a reference.** In a method with `&self`, `self` is a `&Shape`. When you `match self` against `Shape::Circle { radius }`, the pattern looks through the reference and binds `radius` as a `&f64` that borrows the field, not a copy of it. Write `*radius` to get the `f64`. (Arithmetic such as `PI * radius` happens to accept a `&f64` as well, but comparisons like `*radius > 1.0` need the `*`.)

**`&'static str`.** A string literal such as `"circle"` is stored in the compiled program and exists for its whole run. Its type is `&'static str`: a `&str` whose lifetime, `'static`, is the whole program. A function can return one without borrowing from any of its arguments. Lesson 18 is about lifetimes.

**Paths.** `std::f64::consts::PI` is a path: the constant `PI` in the module `consts` for `f64`, in the standard library `std`. You can write the full path wherever you need the value.

## Assignment

In `src/lib.rs`, the enum `Shape` is defined for you. Write:

- `Shape::area(&self) -> f64`: π·r² for a `Circle` (use `std::f64::consts::PI`), width × height for a `Rectangle`, and `0.0` for a `Point`.
- `Shape::name(&self) -> &'static str`: `"circle"`, `"rectangle"` or `"point"`.
- `classify(n: i32) -> &'static str`, one `match`: `"negative"` for numbers below 0, `"zero"` for 0, `"small"` for 1 to 9, and `"large"` for 10 and up. Use a range pattern, and a guard or `|`.
