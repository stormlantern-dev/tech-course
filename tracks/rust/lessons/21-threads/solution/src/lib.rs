use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread;

/// The sum of `values`, computed by `parts` threads (at least 1), each
/// adding up one chunk.
pub fn parallel_sum(values: &[u64], parts: usize) -> u64 {
    if values.is_empty() {
        return 0;
    }
    let size = values.len().div_ceil(parts);
    thread::scope(|s| {
        let mut handles = Vec::new();
        for chunk in values.chunks(size) {
            handles.push(s.spawn(move || chunk.iter().sum::<u64>()));
        }
        let mut total = 0;
        for handle in handles {
            total += handle.join().unwrap();
        }
        total
    })
}

/// 1², 2², …, n², sent one by one over a channel by a spawned thread.
pub fn squares(n: u32) -> Vec<u32> {
    let (sender, receiver) = mpsc::channel();
    thread::spawn(move || {
        for i in 1..=n {
            sender.send(i * i).unwrap();
        }
    });
    receiver.iter().collect()
}

/// `threads` threads each add 1 to a shared counter `per_thread` times;
/// the counter's final value.
pub fn count_together(threads: usize, per_thread: usize) -> usize {
    let counter = Arc::new(Mutex::new(0));
    let mut handles = Vec::new();
    for _ in 0..threads {
        let counter = Arc::clone(&counter);
        handles.push(thread::spawn(move || {
            for _ in 0..per_thread {
                *counter.lock().unwrap() += 1;
            }
        }));
    }
    for handle in handles {
        handle.join().unwrap();
    }
    *counter.lock().unwrap()
}
