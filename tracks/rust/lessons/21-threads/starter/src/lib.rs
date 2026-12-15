use std::sync::mpsc;
use std::sync::{Arc, Mutex};
use std::thread;

/// The sum of `values`, computed by `parts` threads (at least 1), each
/// adding up one chunk.
pub fn parallel_sum(values: &[u64], parts: usize) -> u64 {
    todo!()
}

/// 1², 2², …, n², sent one by one over a channel by a spawned thread.
pub fn squares(n: u32) -> Vec<u32> {
    todo!()
}

/// `threads` threads each add 1 to a shared counter `per_thread` times;
/// the counter's final value.
pub fn count_together(threads: usize, per_thread: usize) -> usize {
    todo!()
}
