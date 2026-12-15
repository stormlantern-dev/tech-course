A **tuple** groups a fixed number of values, each with its own type. Its type is written like the value: `(i32, bool)`. Read a field by position with `.0`, `.1`, and so on:

```rust
let point = (3, true);
let x = point.0;  // 3
let ok = point.1; // true
```

A tuple can be taken apart into variables in one `let`, which is called **destructuring**. Use `_` for a part you do not need:

```rust
let (x, ok) = point;
let (_, flag) = point; // only the second part
```

Tuples are how a function returns more than one value, without declaring a type for it:

```rust
fn div_rem(a: i32, b: i32) -> (i32, i32) {
    (a / b, a % b)
}

let (q, r) = div_rem(17, 5); // 3 and 2
```

An **array** has a fixed length that is part of its type: `[i32; 5]` is exactly five `i32`s, and `[i32; 4]` is a different type. You write one out in full, or as a value repeated: `[0; 5]` is five zeros.

```rust
let primes = [2, 3, 5, 7, 11]; // [i32; 5]
let mut counts = [0; 3];      // [0, 0, 0]
counts[1] += 1;               // [0, 1, 0]
let first = primes[0];        // 2
let n = primes.len();         // 5, a usize
```

An index is a `usize`, starting at 0. An `i32` index does not compile: convert it with `as usize`. Rust never reads past an array's end. An index that is out of range makes the program **panic** when it runs: it stops with a message such as "index out of bounds: the len is 5 but the index is 7". (Lesson 11 covers panics.) When the index is a constant, such as `primes[7]`, the compiler already refuses it.

`for x in values` goes over the elements of an array in order:

```rust
let mut sum = 0;
for p in primes {
    sum += p;
}
```

Prefer that over looping over indexes with `for i in 0..primes.len()` and `primes[i]`: it is shorter and cannot go out of range.

`.len()` gives a `usize`, so combining it with other numbers needs `as`, as in lesson 2: `sum as f64 / values.len() as f64`.

Arrays are for collections whose size is known when you write the code; lesson 6 introduces `Vec`, which can grow.

## Assignment

In `src/lib.rs`:

- `min_max(values: [i32; 5]) -> (i32, i32)` returns the smallest and the largest value, in that order. `min_max([3, 1, 4, 1, 5])` is `(1, 5)`.
- `average(values: [f64; 4]) -> f64` returns the mean of the four values.
- `count_above(values: [i32; 6], limit: i32) -> usize` returns how many values are strictly greater than `limit`.
- `swap(pair: (i32, bool)) -> (bool, i32)` returns the same two values the other way round: `swap((7, true))` is `(true, 7)`.
