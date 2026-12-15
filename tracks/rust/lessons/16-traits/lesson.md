A **trait** is a set of methods that a type promises to have, like an interface in Java or Kotlin. You implement it for a type with `impl Trait for Type`. A trait can give a method a **default** body, which every type gets unless it writes its own:

```rust
pub trait Animal {
    fn name(&self) -> String; // required: no body
    fn greet(&self) -> String {
        // default: may call the other methods
        format!("Hello, I am {}", self.name())
    }
}

pub struct Dog {
    pub name: String,
}

impl Animal for Dog {
    fn name(&self) -> String {
        self.name.clone()
    }
    // no greet: Dog uses the default
}
```

A trait's methods can only be called where the trait is in scope: another crate writes `use animals::Animal;` (or `use animals::*;`) before it calls `dog.greet()`.

## Display

`{}` formats a value through the trait `std::fmt::Display`. Numbers and strings implement it; your own types need an `impl`:

```rust
use std::fmt;

pub struct Money {
    pub cents: u32,
}

impl fmt::Display for Money {
    fn fmt(&self, f: &mut fmt::Formatter) -> fmt::Result {
        write!(f, "{}.{:02} EUR", self.cents / 100, self.cents % 100)
    }
}
```

`write!` is `format!` that writes into the `Formatter` `f` instead of building a `String`, and returns the `fmt::Result` that `fmt` must return. With that one method, `Money` works with `{}` in `println!` and `format!`, and it gets `to_string()`: the standard library implements `to_string` for every type that has `Display`. (`{:?}` uses a different trait, `Debug`, which you derive.)

## Default, From and Into

`Default` gives a type a starting value, `Type::default()`. Derive it when every field has one (0, `false`, an empty `String` or `Vec`), or write it yourself:

```rust
impl Default for Money {
    fn default() -> Self {
        Money { cents: 0 }
    }
}
```

`From<T>` converts a `T` into your type, and implementing it gives you `Into` in the other direction for free:

```rust
impl From<u32> for Money {
    fn from(cents: u32) -> Self {
        Money { cents }
    }
}

let a = Money::from(250);
let b: Money = 250.into(); // `into` needs to know the target type
```

`String::from("hi")` is this same trait.

## Derive

`#[derive(...)]` writes an impl from the type's fields. The standard library can derive `Debug`, `Clone`, `Copy`, `PartialEq`, `Eq`, `PartialOrd`, `Ord`, `Hash` and `Default`. A struct used as a `HashMap` key or in a `HashSet` needs `#[derive(PartialEq, Eq, Hash)]`, and every field must have them too, so a field of type `f64` rules it out.

## The orphan rule

You may implement a trait for a type only if the trait or the type is defined in your own crate. `impl fmt::Display for Money` is fine (`Money` is yours), and so is `impl Animal for i32` (`Animal` is yours); `impl fmt::Display for Vec<i32>` does not compile, because both belong to the standard library. That rule keeps two crates from giving the same type two conflicting impls. To add a trait to a foreign type, wrap it in a struct of your own.

## Assignment

In `src/lib.rs`, fill in the `todo!()`s:

- `Display` for `Point`: `Point { x: 1, y: -2 }` is shown as `(1, -2)`.
- `From<(i32, i32)>` for `Point`: `Point::from((1, 2))` and `(1, 2).into()` give `Point { x: 1, y: 2 }`.
- The trait `Shape` has a required `area` and a default `describe`. Implement `area` for `Square` (side × side) and `Circle` (π·r², with `std::f64::consts::PI`). `Square` keeps the default `describe`, so a square of side 2 gives `"a shape with area 4.0"`. `Circle` overrides it: `"a circle with radius {radius}"`, so radius 1.5 gives `"a circle with radius 1.5"` and radius 2 gives `"a circle with radius 2"`.
