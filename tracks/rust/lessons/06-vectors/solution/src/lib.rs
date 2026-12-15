/// "Hello, <name>!" for every name, in order.
pub fn greet_all(names: &[String]) -> Vec<String> {
    let mut out = Vec::new();
    for name in names {
        out.push(format!("Hello, {name}!"));
    }
    out
}

/// The sum of the words' lengths, in bytes.
pub fn total_length(words: &[String]) -> usize {
    let mut total = 0;
    for word in words {
        total += word.len();
    }
    total
}

/// The even numbers, in order.
pub fn evens(numbers: &[i32]) -> Vec<i32> {
    let mut out = Vec::new();
    for n in numbers {
        if n % 2 == 0 {
            out.push(*n);
        }
    }
    out
}

/// Doubles every number in place.
pub fn double_all(numbers: &mut [i32]) {
    for n in numbers {
        *n *= 2;
    }
}
