use traits::*;

#[test]
fn point_display() {
    assert_eq!(format!("{}", Point { x: 1, y: 2 }), "(1, 2)");
    assert_eq!(format!("{}", Point { x: -3, y: 0 }), "(-3, 0)");
}

#[test]
fn point_to_string() {
    assert_eq!(Point { x: 10, y: -20 }.to_string(), "(10, -20)", "to_string comes from Display");
}

#[test]
fn point_from_tuple() {
    assert_eq!(Point::from((1, 2)), Point { x: 1, y: 2 });
    let p: Point = (-5, 7).into();
    assert_eq!(p, Point { x: -5, y: 7 }, "(-5, 7).into()");
}

#[test]
fn square_area() {
    assert_eq!(Square { side: 2.0 }.area(), 4.0);
    assert_eq!(Square { side: 1.5 }.area(), 2.25);
}

#[test]
fn circle_area() {
    let a = Circle { radius: 2.0 }.area();
    assert!((a - 12.566370614359172).abs() < 1e-9, "Circle {{ radius: 2.0 }}.area() = {a}, want 12.566370614359172");
}

#[test]
fn square_default_describe() {
    assert_eq!(Square { side: 2.0 }.describe(), "a shape with area 4.0", "Square keeps the default describe");
    assert_eq!(Square { side: 1.1 }.describe(), "a shape with area 1.2");
}

#[test]
fn circle_describe() {
    assert_eq!(Circle { radius: 1.5 }.describe(), "a circle with radius 1.5");
    assert_eq!(Circle { radius: 2.0 }.describe(), "a circle with radius 2");
}
