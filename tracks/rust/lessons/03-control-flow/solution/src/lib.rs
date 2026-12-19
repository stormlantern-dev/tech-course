/// -1 for a negative `n`, 0 for zero, 1 for a positive `n`.
pub fn sign(n: i32) -> i32 {
    if n < 0 {
        -1
    } else if n == 0 {
        0
    } else {
        1
    }
}

/// 1 + 2 + … + n, or 0 when `n` is 0.
pub fn sum_to(n: u32) -> u32 {
    let mut total = 0;
    for i in 1..=n {
        total += i;
    }
    total
}

/// The number of steps until `n` (at least 1) reaches 1: an even `n` is
/// halved, an odd `n` becomes 3 * n + 1.
pub fn collatz_steps(n: u64) -> u32 {
    let mut n = n;
    let mut steps = 0;
    while n != 1 {
        if n % 2 == 0 {
            n /= 2;
        } else {
            n = 3 * n + 1;
        }
        steps += 1;
    }
    steps
}

/// "FizzBuzz" if `n` is divisible by 3 and 5, "Fizz" by 3 only, "Buzz" by 5
/// only, otherwise the number, e.g. "7".
pub fn fizzbuzz(n: u32) -> String {
    if n % 15 == 0 {
        String::from("FizzBuzz")
    } else if n % 3 == 0 {
        String::from("Fizz")
    } else if n % 5 == 0 {
        String::from("Buzz")
    } else {
        n.to_string()
    }
}
