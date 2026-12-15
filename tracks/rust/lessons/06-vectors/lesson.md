A **`Vec<T>`** is a growable list of values of type `T`, stored on the heap. It owns its elements: when the `Vec` is dropped, they are too.

```rust
let mut names = Vec::new();         // the element type is inferred from the push
names.push(String::from("Ada"));
let primes = vec![2, 3, 5, 7];      // vec! builds one from values: Vec<i32>
let n = primes.len();               // 4, a usize
let empty = primes.is_empty();      // false
let first = primes[0];              // 2; out of range panics, as with arrays
let has_five = primes.contains(&5); // true; contains takes a reference
```

A `Vec` needs `mut` to `push`, like any variable you change. `Vec::new()` on its own does not say what it holds; if nothing later tells the compiler, annotate it: `let v: Vec<i32> = Vec::new();`.

**Looping.** How you write the `for` decides whether the loop borrows or takes the elements:

```rust
for p in &primes {       // p is a &i32; primes stays usable
    println!("{p}");
}
let mut scores = vec![1, 2, 3];
for s in &mut scores {   // s is a &mut i32
    *s += 10;            // scores is now [11, 12, 13]
}
for name in names {      // moves each String out: names is gone afterwards
    println!("{name}");
}
```

Arithmetic works on a `&i32` directly: `p % 2` is an `i32`. Comparing does not: `p > 2` is a compile error. Write `*p` for the `i32` itself, both to compare it (`*p > 2`) and to store it in an `i32` variable or `push` it into a `Vec<i32>`.

A **slice**, `&[T]`, borrows a run of elements that sit next to each other: all of a `Vec` or an array, or part of one. It is a reference, so it does not own anything. `&v[a..b]` takes elements `a` up to, not including, `b`, and `&v[a..]` everything from `a`:

```rust
let v = vec![10, 20, 30, 40];
let middle = &v[1..3]; // [20, 30]
let tail = &v[2..];    // [30, 40]
```

A function that only reads a list should take `&[T]`, not `&Vec<T>`: a `&Vec<T>` turns into a `&[T]` by itself (the same deref coercion as `&String` to `&str`), and a slice also accepts an array or part of a list.

```rust
fn sum(numbers: &[i32]) -> i32 {
    let mut total = 0;
    for n in numbers {   // numbers already is a reference: n is a &i32
        total += n;
    }
    total
}
sum(&v);       // the whole Vec
sum(&v[0..2]); // 10 + 20
sum(&[1, 2]);  // an array works too
```

`&mut [T]` is a mutable slice: the function can change the elements in place, but not add or remove any, since the length belongs to the `Vec`. A `for` loop over a `&mut [T]` gives a `&mut T` for each element. The caller passes `&mut v`.

To give back a new list, build a `Vec` in the function and return it: the caller becomes its owner.

## Assignment

In `src/lib.rs`:

- `greet_all(names: &[String]) -> Vec<String>` returns `"Hello, <name>!"` for each name, in order. The caller keeps its names.
- `total_length(words: &[String]) -> usize` returns the sum of the words' lengths in bytes. Use a `for` loop.
- `evens(numbers: &[i32]) -> Vec<i32>` returns the even numbers, in order.
- `double_all(numbers: &mut [i32])` doubles every number in place.
