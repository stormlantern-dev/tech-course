use std::cell::RefCell;
use std::rc::Rc;

/// An arithmetic expression: a tree of numbers and operations.
#[derive(Debug)]
pub enum Expr {
    Num(f64),
    Add(Box<Expr>, Box<Expr>),
    Mul(Box<Expr>, Box<Expr>),
    Neg(Box<Expr>),
}

impl Expr {
    /// The value of the expression.
    pub fn eval(&self) -> f64 {
        todo!()
    }

    /// How many numbers the expression contains.
    pub fn count_nums(&self) -> usize {
        todo!()
    }
}

/// A list of strings with any number of owners, each of which can change it.
pub type Shared = Rc<RefCell<Vec<String>>>;

/// A new, empty shared list.
pub fn new_shared() -> Shared {
    todo!()
}

/// Adds `item` to the end of the list.
pub fn add(list: &Shared, item: &str) {
    todo!()
}

/// Another owner of the same list.
pub fn share(list: &Shared) -> Shared {
    todo!()
}
