A **generic** function works for many types. You name a type parameter in angle brackets and use it like a type:

```rust
fn swap<T>(pair: (T, T)) -> (T, T) {
    let (a, b) = pair;
    (b, a)
}
```

Unlike Java's generics, the body may only do with a `T` what its **trait bounds** allow. A bare `T` can be moved, borrowed and dropped, but not compared, copied or printed. To compare two `T`s with `>` the type must implement `PartialOrd`; to copy one out of a slice it must be `Copy`. You list bounds with `+`:

```rust
fn bigger<T: PartialOrd + Copy>(a: &T, b: &T) -> T {
    if *a > *b { *a } else { *b }
}
```

When the bounds get long, move them to a `where` clause after the signature; it means the same:

```rust
fn bigger<T>(a: &T, b: &T) -> T
where
    T: PartialOrd + Copy,
{
    if *a > *b { *a } else { *b }
}
```

Calling a generic function needs no type argument: `bigger(&3, &5)` makes `T` an `i32`. The compiler then builds a separate copy of the function for each type you use it with. That is **static dispatch**: every call is resolved at compile time, as fast as if you had written each version by hand.

A **generic struct** takes type parameters too, and so does its `impl` block: `impl<T>` declares the `T` that `Pair<T>` then uses.

```rust
pub struct Pair<T> {
    a: T,
    b: T,
}

impl<T> Pair<T> {
    pub fn new(a: T, b: T) -> Self {
        Pair { a, b }
    }
    pub fn first(&self) -> &T {
        &self.a
    }
}
```

`Vec<T>` and `Option<T>` are generic types like this one.

**`impl Trait`** is a short way to write a bound. In argument position, `fn show(items: &[impl Display])` means "a slice of some type that implements `Display`", the same as a `<T: Display>` parameter. In return position, `fn evens() -> impl Iterator<Item = u32>` returns one concrete type without naming it, which is handy for iterator chains and closures.

All of that picks one type per call. A `Vec<T>` still holds values of one `T`. To keep a square and a circle in the same list, you need a **trait object**: `dyn Shape` means "some value whose type implements `Shape`". Its size is not known at compile time, so you always hold one behind a pointer: `&dyn Shape` borrows one, and `Box<dyn Shape>` owns one, stored on the heap (lesson 20 covers `Box`).

```rust
let shapes: Vec<Box<dyn Shape>> = vec![
    Box::new(Square { side: 2.0 }),
    Box::new(Circle { radius: 1.0 }),
];
for s in &shapes {
    println!("{}", s.area()); // a method call sees through the Box
}
```

A call on a trait object is **dynamic dispatch**: the program looks up which `area` to run when the call happens, from a table that the pointer carries along. That costs a little, like a call through an interface in Java. Use generics when one type per call is enough, and `dyn Trait` when you need different types together.

## Assignment

In `src/lib.rs`:

- `largest(values: &[T]) -> Option<T>` returns the largest value, or `None` for an empty slice. It must work for any `T: PartialOrd + Copy`: numbers, `char`s, floats.
- `Stack<T>` is a last-in, first-out stack that keeps its items in a `Vec<T>`. Write `new`, `push`, `pop` (the last item pushed, or `None`), `peek` (a reference to the top item, without taking it off), `len` and `is_empty`.
- `total_area(shapes: &[Box<dyn Shape>]) -> f64` returns the sum of the areas of all shapes, `0.0` for none. `Shape`, `Square` and `Circle` are given.
