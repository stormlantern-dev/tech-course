use generics::*;

#[test]
fn largest_number() {
    assert_eq!(largest(&[3, 9, 2]), Some(9));
    assert_eq!(largest(&[-5, -2, -8]), Some(-2));
    assert_eq!(largest(&[7]), Some(7));
    assert_eq!(largest(&[4, 4, 1]), Some(4));
}

#[test]
fn largest_of_other_types() {
    assert_eq!(largest(&[1.5, 0.25, 2.75]), Some(2.75));
    assert_eq!(largest(&['b', 'z', 'a']), Some('z'));
    assert_eq!(largest(&[10_u64, 20, 5]), Some(20));
}

#[test]
fn largest_of_nothing() {
    let empty: [i32; 0] = [];
    assert_eq!(largest(&empty), None, "largest(&[]) should be None");
}

#[test]
fn stack_starts_empty() {
    let s: Stack<i32> = Stack::new();
    assert_eq!(s.len(), 0);
    assert!(s.is_empty(), "a new stack should be empty");
    assert_eq!(s.peek(), None);
}

#[test]
fn stack_pushes_and_pops_last_first() {
    let mut s = Stack::new();
    s.push(1);
    s.push(2);
    s.push(3);
    assert_eq!(s.len(), 3);
    assert!(!s.is_empty(), "a stack with 3 items should not be empty");
    assert_eq!(s.peek(), Some(&3), "peek should show the last item pushed");
    assert_eq!(s.len(), 3, "peek should not take the item off");
    assert_eq!(s.pop(), Some(3));
    assert_eq!(s.pop(), Some(2));
    assert_eq!(s.pop(), Some(1));
    assert_eq!(s.pop(), None, "pop on an empty stack should be None");
    assert!(s.is_empty());
}

#[test]
fn stack_holds_strings() {
    let mut s = Stack::new();
    s.push(String::from("a"));
    s.push(String::from("b"));
    assert_eq!(s.peek(), Some(&String::from("b")));
    assert_eq!(s.pop(), Some(String::from("b")));
    assert_eq!(s.len(), 1);
}

#[test]
fn total_area_of_mixed_shapes() {
    let shapes: Vec<Box<dyn Shape>> = vec![
        Box::new(Square { side: 2.0 }),
        Box::new(Circle { radius: 1.0 }),
        Box::new(Square { side: 3.0 }),
    ];
    let got = total_area(&shapes);
    let want = 4.0 + std::f64::consts::PI + 9.0;
    assert!((got - want).abs() < 1e-9, "total_area(square 2, circle 1, square 3) = {got}, want {want}");
}

#[test]
fn total_area_of_nothing() {
    assert_eq!(total_area(&[]), 0.0, "total_area(&[]) should be 0");
}
