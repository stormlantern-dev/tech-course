use control_flow::*;

#[test]
fn sign_of_negative() {
    for n in [-1, -5, i32::MIN] {
        let got = sign(n);
        assert_eq!(got, -1, "sign({n}) = {got}, want -1");
    }
}

#[test]
fn sign_of_zero() {
    let got = sign(0);
    assert_eq!(got, 0, "sign(0) = {got}, want 0");
}

#[test]
fn sign_of_positive() {
    for n in [1, 42, i32::MAX] {
        let got = sign(n);
        assert_eq!(got, 1, "sign({n}) = {got}, want 1");
    }
}

#[test]
fn sums_up_to_n() {
    for (n, want) in [(1, 1), (3, 6), (10, 55), (100, 5050)] {
        let got = sum_to(n);
        assert_eq!(got, want, "sum_to({n}) = {got}, want {want}");
    }
}

#[test]
fn sum_to_zero() {
    let got = sum_to(0);
    assert_eq!(got, 0, "sum_to(0) = {got}, want 0");
}

#[test]
fn collatz_of_one() {
    let got = collatz_steps(1);
    assert_eq!(got, 0, "collatz_steps(1) = {got}, want 0");
}

#[test]
fn counts_collatz_steps() {
    for (n, want) in [(2, 1), (6, 8), (7, 16), (27, 111), (1024, 10)] {
        let got = collatz_steps(n);
        assert_eq!(got, want, "collatz_steps({n}) = {got}, want {want}");
    }
}

#[test]
fn fizzbuzz_numbers() {
    for (n, want) in [(1, "1"), (2, "2"), (7, "7"), (98, "98")] {
        let got = fizzbuzz(n);
        assert_eq!(got, want, "fizzbuzz({n}) = {got:?}, want {want:?}");
    }
}

#[test]
fn fizzbuzz_fizz() {
    for n in [3, 6, 9, 99] {
        let got = fizzbuzz(n);
        assert_eq!(got, "Fizz", "fizzbuzz({n}) = {got:?}, want \"Fizz\"");
    }
}

#[test]
fn fizzbuzz_buzz() {
    for n in [5, 10, 25, 100] {
        let got = fizzbuzz(n);
        assert_eq!(got, "Buzz", "fizzbuzz({n}) = {got:?}, want \"Buzz\"");
    }
}

#[test]
fn fizzbuzz_both() {
    for n in [15, 30, 45, 90] {
        let got = fizzbuzz(n);
        assert_eq!(
            got, "FizzBuzz",
            "fizzbuzz({n}) = {got:?}, want \"FizzBuzz\""
        );
    }
}
