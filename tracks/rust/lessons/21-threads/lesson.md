`std::thread::spawn` runs a closure in a new thread and returns a `JoinHandle`. `join()` waits for the thread to finish and gives back the closure's result, as a `Result` that is `Err` if the thread panicked:

```rust
use std::thread;

let name = String::from("worker");
let handle = thread::spawn(move || format!("hello from {name}"));
let text = handle.join().unwrap();
```

A spawned thread may run longer than the function that started it, so its closure may not borrow that function's local variables: it has to own what it uses. `move` makes the closure take ownership of the variables it mentions; without it, a closure that uses a local variable by reference does not compile here.

Often you only need threads for part of a function. **`thread::scope`** waits for every thread spawned in it before it returns, so those threads may borrow local data:

```rust
let values = vec![1, 2, 3, 4, 5, 6];
let total: i32 = thread::scope(|s| {
    let mut handles = Vec::new();
    for chunk in values.chunks(4) {
        handles.push(s.spawn(move || chunk.iter().sum::<i32>()));
    }
    let mut total = 0;
    for h in handles {
        total += h.join().unwrap();
    }
    total
});
```

`chunks(4)` splits a slice into slices of 4 elements, the last one shorter: here `[1, 2, 3, 4]` and `[5, 6]`. The `move` copies the `chunk` reference into the thread, not the data. Spawn all threads before joining any: if you join each right after spawning it, the threads run one after another. To get at most `n` chunks, use a chunk size of `len.div_ceil(n)` (division rounded up); `chunks` panics on a size of 0.

Threads can also send each other values through a **channel**. `std::sync::mpsc::channel()` returns a sender and a receiver; `send` puts a value in, `recv` waits for the next one. A `for` loop over the receiver (or `receiver.iter()`) yields values in the order they were sent, and ends when every sender is dropped:

```rust
use std::sync::mpsc;

let (sender, receiver) = mpsc::channel();
thread::spawn(move || {
    for word in ["one", "two"] {
        sender.send(word).unwrap();
    }
}); // the thread ends, its sender is dropped
for word in receiver {
    println!("{word}");
}
```

If a sender stays alive, say one you kept in the main thread, the loop waits forever.

To share one value between threads that can each change it, combine **`Arc`** and **`Mutex`** (both in `std::sync`). `Arc<T>` is the thread-safe `Rc<T>`: `Arc::clone` gives another owner. `Mutex<T>` lets one thread at a time at the value: `lock()` waits for its turn and returns a guard that acts as `&mut T`, and the lock is released when the guard is dropped. `lock()` returns a `Result`, an `Err` only if another thread panicked while holding the lock, so `lock().unwrap()` is the usual call:

```rust
use std::sync::{Arc, Mutex};

let hits = Arc::new(Mutex::new(0));
let h = Arc::clone(&hits);
thread::spawn(move || *h.lock().unwrap() += 1).join().unwrap();
println!("{}", *hits.lock().unwrap()); // 1
```

Clone the `Arc` before the `move` closure, once per thread, so each thread owns its own `Arc`.

The compiler checks all of this. A value can be moved to another thread only if its type is **`Send`**; `Rc` is not (its count is not updated atomically), so moving an `Rc` into a spawned thread is a compile error, not a race.

This browser runs Linux on one CPU, so your threads take turns rather than run at the same time. The program's logic, and the answers, are the same.

## Assignment

In `src/lib.rs`:

- `parallel_sum(values: &[u64], parts: usize) -> u64` splits `values` into at most `parts` chunks (`parts` is at least 1), sums each chunk in its own scoped thread, and returns the total. An empty slice sums to 0.
- `squares(n: u32) -> Vec<u32>`: a spawned thread sends 1², 2², …, n² over a channel; collect them, in order. `squares(0)` is empty.
- `count_together(threads: usize, per_thread: usize) -> usize`: start `threads` threads that each add 1 to a shared `Arc<Mutex<usize>>` counter `per_thread` times, join them all, and return the counter's value.
