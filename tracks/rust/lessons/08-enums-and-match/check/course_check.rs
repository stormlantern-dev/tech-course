use shapes::*;

#[test]
fn circle_area() {
    let got = Shape::Circle { radius: 2.0 }.area();
    assert!(
        (got - 12.566370614359172).abs() < 1e-9,
        "Circle {{ radius: 2.0 }}.area() = {got}, want about 12.566"
    );
}

#[test]
fn rectangle_area() {
    let got = Shape::Rectangle { width: 3.0, height: 4.5 }.area();
    assert_eq!(got, 13.5, "Rectangle {{ width: 3.0, height: 4.5 }}.area() = {got}, want 13.5");
}

#[test]
fn point_area() {
    let got = Shape::Point.area();
    assert_eq!(got, 0.0, "Point.area() = {got}, want 0.0");
}

#[test]
fn names() {
    assert_eq!(Shape::Circle { radius: 1.0 }.name(), "circle");
    assert_eq!(Shape::Rectangle { width: 1.0, height: 1.0 }.name(), "rectangle");
    assert_eq!(Shape::Point.name(), "point");
}

fn check(n: i32, want: &str) {
    let got = classify(n);
    assert_eq!(got, want, "classify({n}) = {got:?}, want {want:?}");
}

#[test]
fn classify_negative() {
    check(-1, "negative");
    check(-50, "negative");
    check(i32::MIN, "negative");
}

#[test]
fn classify_zero() {
    check(0, "zero");
}

#[test]
fn classify_small() {
    check(1, "small");
    check(5, "small");
    check(9, "small");
}

#[test]
fn classify_large() {
    check(10, "large");
    check(1000, "large");
    check(i32::MAX, "large");
}
