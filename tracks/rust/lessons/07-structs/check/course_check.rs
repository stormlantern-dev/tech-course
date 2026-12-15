use structs::*;

#[test]
fn new_sets_the_fields() {
    let r = Rectangle::new(3.0, 4.5);
    assert_eq!(r.width, 3.0, "Rectangle::new(3.0, 4.5).width");
    assert_eq!(r.height, 4.5, "Rectangle::new(3.0, 4.5).height");
}

#[test]
fn area() {
    let got = Rectangle::new(3.0, 4.5).area();
    assert_eq!(got, 13.5, "Rectangle::new(3.0, 4.5).area() = {got}, want 13.5");
    let got = Rectangle::new(0.0, 7.0).area();
    assert_eq!(got, 0.0, "Rectangle::new(0.0, 7.0).area() = {got}, want 0.0");
}

#[test]
fn can_hold_a_smaller_one() {
    let big = Rectangle::new(10.0, 8.0);
    let small = Rectangle::new(4.0, 3.0);
    assert!(big.can_hold(&small), "10x8 can hold 4x3: got false, want true");
    assert!(!small.can_hold(&big), "4x3 can hold 10x8: got true, want false");
}

#[test]
fn can_hold_needs_both_sides_strictly_larger() {
    let a = Rectangle::new(10.0, 8.0);
    let wide = Rectangle::new(12.0, 2.0);
    let same_width = Rectangle::new(10.0, 2.0);
    assert!(!a.can_hold(&wide), "10x8 can hold 12x2: got true, want false");
    assert!(!wide.can_hold(&a), "12x2 can hold 10x8: got true, want false");
    assert!(!a.can_hold(&same_width), "10x8 can hold 10x2: got true, want false");
    assert!(!a.can_hold(&a.clone()), "10x8 can hold 10x8: got true, want false");
}

#[test]
fn scaled() {
    let r = Rectangle::new(3.0, 4.0);
    let got = r.clone().scaled(2.5);
    assert_eq!(got, Rectangle::new(7.5, 10.0), "3x4 scaled by 2.5");
    assert_eq!(r.scaled(1.0), Rectangle::new(3.0, 4.0), "3x4 scaled by 1.0");
}

#[test]
fn counter_starts_at_zero() {
    assert_eq!(Counter::new().count(), 0, "Counter::new().count()");
}

#[test]
fn counter_counts() {
    let mut c = Counter::new();
    c.increment();
    c.increment();
    c.increment();
    assert_eq!(c.count(), 3, "count() after three increments");
}
