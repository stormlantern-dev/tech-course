`if` needs no parentheses around its condition, but always needs braces. The condition must be a `bool`: Rust does not treat `0` or an empty value as false.

```rust
if n < 0 {
    println!("negative");
} else if n == 0 {
    println!("zero");
} else {
    println!("positive");
}
```

The comparisons are `== != < > <= >=`, and conditions combine with `&&` (and), `||` (or) and `!` (not). `&&` and `||` stop early: in `a && b`, `b` is not evaluated when `a` is false.

`if` is an **expression**: it has a value, so it replaces the `?:` operator of other languages. Both branches must have the same type, and there must be an `else`:

```rust
let parity = if n % 2 == 0 { "even" } else { "odd" };
```

Because a block's last expression is its value, a function body can be a single `if`/`else` whose branches are the results.

**Loops.** `while` runs as long as its condition holds. `loop` runs until a `break`, and `break` can carry a value out, which makes the `loop` an expression:

```rust
let mut x = 1;
while x < 100 {
    x *= 2;
}

let mut tries = 0;
let found = loop {
    tries += 1;
    if tries * tries > 50 {
        break tries; // found is 8
    }
};
```

`for` loops over something that produces values. A **range** `a..b` counts from `a` up to, but not including, `b`; `a..=b` includes `b`. `3..3` is empty and `3..=3` holds just `3`; a range whose end comes before its start, such as `5..2`, is empty, and the body does not run at all.

```rust
for i in 0..3 {
    println!("{i}"); // 0, 1, 2
}
for i in 1..=3 {
    if i == 2 {
        continue; // skip the rest of this round
    }
    println!("{i}"); // 1, 3
}
```

There is no C-style `for (i = 0; ...; i++)`.

`return value;` leaves a function early, from anywhere in it. Use it for the special cases at the top, and let the tail expression give the normal result:

```rust
fn describe(n: i32) -> String {
    if n == 0 {
        return String::from("nothing");
    }
    format!("{n} things")
}
```

A string literal such as `"nothing"` is a `&str`, fixed text built into the program, not a `String`. Where a `String` is wanted, returning `"nothing"` does not compile (*expected `String`, found `&str`*). Make a `String` from it with `String::from("nothing")` or `"nothing".to_string()`; `format!` gives a `String` too. Lesson 5 explains the difference between the two.

A function without `->` returns `()`, the **unit** type: a value that carries no information, like `void` elsewhere. A block that ends in a statement (with `;`) has the value `()` too, and so does an empty block `{}`, which does nothing. You will meet `()` again where a type has to be written out, such as `Result<(), String>` in lesson 11.

Parameters are immutable, like any variable. To change one inside the function, shadow it with a mutable copy: `let mut n = n;`.

## Assignment

In `src/lib.rs`:

- `sign(n: i32) -> i32` returns `-1` for a negative `n`, `0` for zero and `1` for a positive `n`.
- `sum_to(n: u32) -> u32` returns `1 + 2 + … + n` (`0` for `0`), using a `for` loop over a range. `sum_to(10)` is `55`.
- `collatz_steps(n: u64) -> u32` counts the steps until `n` reaches `1`, where a step halves an even `n` and turns an odd `n` into `3 * n + 1`. `collatz_steps(1)` is `0`; `collatz_steps(6)` is `8` (6, 3, 10, 5, 16, 8, 4, 2, 1). `n` is at least `1`. Use `while` or `loop`.
- `fizzbuzz(n: u32) -> String` returns `"FizzBuzz"` if `n` is divisible by both 3 and 5, `"Fizz"` if only by 3, `"Buzz"` if only by 5, and otherwise the number itself, e.g. `"7"`. All four results are a `String`: `String::from("Fizz")`, and `format!("{n}")` or `n.to_string()` for the number.
