use shapes::*;

#[test]
fn areas() {
    let c = Shape::Circle { radius: 2.0 };
    assert!((c.area() - 12.566370614359172).abs() < 1e-9, "circle of radius 2: got {}", c.area());
    assert_eq!(Shape::Rectangle { width: 3.0, height: 4.5 }.area(), 13.5);
    assert_eq!(Shape::Point.area(), 0.0);
}

#[test]
fn names() {
    assert_eq!(Shape::Circle { radius: 1.0 }.name(), "circle");
    assert_eq!(Shape::Rectangle { width: 1.0, height: 1.0 }.name(), "rectangle");
    assert_eq!(Shape::Point.name(), "point");
}

#[test]
fn counts() {
    let mut c = Counter::new();
    assert_eq!(c.count(), 0);
    c.increment();
    c.increment();
    c.increment();
    assert_eq!(c.count(), 3);
}
