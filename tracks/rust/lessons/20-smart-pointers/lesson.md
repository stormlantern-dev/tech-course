Rust stores a value directly where it is declared: in a variable, a field, an element. So the compiler must know each type's size, and this enum has none:

```rust
enum List {
    Item(i32, List),
    End,
}
// error[E0072]: recursive type `List` has infinite size
```

A `List` would contain a `List`, which contains a `List`... A **`Box<T>`** fixes that. `Box::new(value)` moves the value to the **heap** and gives you a box that owns it; the box itself is just a pointer, with a fixed size:

```rust
enum List {
    Item(i32, Box<List>),
    End,
}

let list = List::Item(1, Box::new(List::Item(2, Box::new(List::End))));
```

When the box is dropped, so is the value in it. You use a box like the value: `*b` reaches the value, and method calls see through it, so `b.len()` calls `len` on what the box holds. Box is also what held your trait objects in lesson 17.

Ownership in Rust means one owner. Sometimes a value really has several: two parts of a program use the same list, and neither should decide when it goes away. **`Rc<T>`** (reference counted, in `std::rc`) allows that:

```rust
use std::rc::Rc;

let a = Rc::new(String::from("shared"));
let b = Rc::clone(&a);               // a second owner, same String
println!("{}", Rc::strong_count(&a)); // 2
drop(b);                              // drop b now: count back to 1
```

`Rc::clone` copies only the pointer and adds one to the count; the value is dropped when the last owner is. Write `Rc::clone(&a)` rather than `a.clone()`: it does the same, but shows the reader that nothing big is copied. An `Rc` gives only shared access (`&T`): with several owners, the borrowing rules forbid changing the value through any of them. An `Rc` is also for one thread only; lesson 21 has its thread-safe twin.

To change a value that is shared, wrap it in a **`RefCell<T>`** (in `std::cell`). It has the same rules as references, any number of readers or one writer, but checks them **while the program runs** instead of at compile time:

```rust
use std::cell::RefCell;

let cell = RefCell::new(vec![1, 2]);
cell.borrow_mut().push(3);           // a temporary &mut, released at the ;
println!("{}", cell.borrow().len()); // 3
```

`borrow()` gives a shared borrow and `borrow_mut()` a mutable one; each lasts as long as the value it returns. Break the rule and the program panics, saying the `RefCell` is already borrowed:

```rust
let r = cell.borrow();
cell.borrow_mut().push(4); // panics: r still borrows the cell
```

Together, `Rc<RefCell<T>>` is a value with several owners, each of which can change it. A long type like that can get a shorter name with `type`, an alias that means exactly the same type:

```rust
type Counter = Rc<RefCell<u32>>;

let c: Counter = Rc::new(RefCell::new(0));
let d = Rc::clone(&c);
*d.borrow_mut() += 1;
println!("{}", c.borrow()); // 1
```

Reach for these only when plain ownership and borrowing do not fit: most Rust code needs no `Rc` or `RefCell` at all.

## Assignment

In `src/lib.rs`:

- `Expr` is a tree of numbers, sums, products and negations. Write `eval(&self) -> f64`, its value, and `count_nums(&self) -> usize`, how many `Num`s it contains. `(1 + 2) * -(4)` evaluates to `-12` and has 3 numbers.
- `Shared` is a list of strings with several owners. Write `new_shared()` (an empty list), `add(list, item)` (appends `item`) and `share(list)` (another owner of the same list, not a copy: what is added through one owner is seen through all of them, and `Rc::strong_count` counts them).
