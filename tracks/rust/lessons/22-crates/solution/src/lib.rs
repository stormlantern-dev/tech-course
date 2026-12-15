/// A random number from 1 to 6.
pub fn roll_die() -> u8 {
    rand::random_range(1..=6)
}

/// `n` rolls of a die.
pub fn roll_many(n: usize) -> Vec<u8> {
    (0..n).map(|_| roll_die()).collect()
}
