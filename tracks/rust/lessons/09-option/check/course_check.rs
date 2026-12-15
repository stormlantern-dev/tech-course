use options::*;

#[test]
fn oldest_finds_the_highest() {
    let got = oldest(&[36, 8, 71, 12]);
    assert_eq!(got, Some(71), "oldest(&[36, 8, 71, 12]) = {got:?}, want Some(71)");
    let got = oldest(&[5]);
    assert_eq!(got, Some(5), "oldest(&[5]) = {got:?}, want Some(5)");
    let got = oldest(&[0, 0]);
    assert_eq!(got, Some(0), "oldest(&[0, 0]) = {got:?}, want Some(0)");
}

#[test]
fn oldest_of_nothing() {
    let got = oldest(&[]);
    assert_eq!(got, None, "oldest(&[]) = {got:?}, want None");
}

#[test]
fn divides() {
    for (a, b, want) in [(7, 2, 3), (-7, 2, -3), (0, 5, 0), (9, -3, -3)] {
        let got = divide(a, b);
        assert_eq!(got, Some(want), "divide({a}, {b}) = {got:?}, want Some({want})");
    }
}

#[test]
fn divide_by_zero() {
    let got = divide(1, 0);
    assert_eq!(got, None, "divide(1, 0) = {got:?}, want None");
    let got = divide(0, 0);
    assert_eq!(got, None, "divide(0, 0) = {got:?}, want None");
}

#[test]
fn second_value() {
    let got = second(&[1, 2, 3]);
    assert_eq!(got, Some(2), "second(&[1, 2, 3]) = {got:?}, want Some(2)");
    let got = second(&[4, -9]);
    assert_eq!(got, Some(-9), "second(&[4, -9]) = {got:?}, want Some(-9)");
}

#[test]
fn second_of_too_few() {
    let got = second(&[1]);
    assert_eq!(got, None, "second(&[1]) = {got:?}, want None");
    let got = second(&[]);
    assert_eq!(got, None, "second(&[]) = {got:?}, want None");
}

#[test]
fn first_plus_last_adds() {
    let got = first_plus_last(&[1, 2, 3]);
    assert_eq!(got, Some(4), "first_plus_last(&[1, 2, 3]) = {got:?}, want Some(4)");
    let got = first_plus_last(&[5]);
    assert_eq!(got, Some(10), "first_plus_last(&[5]) = {got:?}, want Some(10)");
}

#[test]
fn first_plus_last_of_nothing() {
    let got = first_plus_last(&[]);
    assert_eq!(got, None, "first_plus_last(&[]) = {got:?}, want None");
}
