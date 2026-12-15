use pointers::*;
use std::rc::Rc;

fn num(n: f64) -> Box<Expr> {
    Box::new(Expr::Num(n))
}

#[test]
fn evaluates_a_number() {
    assert_eq!(Expr::Num(2.5).eval(), 2.5);
}

#[test]
fn evaluates_operations() {
    assert_eq!(Expr::Add(num(1.0), num(2.0)).eval(), 3.0, "1 + 2");
    assert_eq!(Expr::Mul(num(3.0), num(4.0)).eval(), 12.0, "3 * 4");
    assert_eq!(Expr::Neg(num(5.0)).eval(), -5.0, "-5");
}

#[test]
fn evaluates_a_tree() {
    // (1 + 2) * -(4) = -12
    let e = Expr::Mul(Box::new(Expr::Add(num(1.0), num(2.0))), Box::new(Expr::Neg(num(4.0))));
    assert_eq!(e.eval(), -12.0, "(1 + 2) * -(4)");
}

#[test]
fn counts_numbers() {
    assert_eq!(Expr::Num(1.0).count_nums(), 1);
    let e = Expr::Add(Box::new(Expr::Mul(num(2.0), num(3.0))), Box::new(Expr::Neg(num(4.0))));
    assert_eq!(e.count_nums(), 3, "(2 * 3) + -(4) has 3 numbers");
}

#[test]
fn new_list_is_empty() {
    let list = new_shared();
    assert!(list.borrow().is_empty(), "new_shared() should be empty");
    assert_eq!(Rc::strong_count(&list), 1, "new_shared() should have one owner");
}

#[test]
fn adds_items_in_order() {
    let list = new_shared();
    add(&list, "a");
    add(&list, "b");
    assert_eq!(*list.borrow(), vec!["a".to_string(), "b".to_string()]);
}

#[test]
fn owners_see_each_others_changes() {
    let first = new_shared();
    add(&first, "milk");
    let second = share(&first);
    add(&second, "eggs");
    add(&first, "bread");
    let want = vec!["milk".to_string(), "eggs".to_string(), "bread".to_string()];
    assert_eq!(*first.borrow(), want, "the list seen through the first owner");
    assert_eq!(*second.borrow(), want, "the list seen through the second owner");
}

#[test]
fn counts_owners() {
    let first = new_shared();
    let second = share(&first);
    assert_eq!(Rc::strong_count(&first), 2, "after one share, 2 owners");
    let third = share(&second);
    assert_eq!(Rc::strong_count(&first), 3, "after two shares, 3 owners");
    drop(second);
    drop(third);
    assert_eq!(Rc::strong_count(&first), 1, "after dropping the shares, 1 owner");
}
