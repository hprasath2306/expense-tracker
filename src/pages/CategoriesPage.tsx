import { ask } from '../utils/confirm';
import { Search, ChevronRight } from 'lucide-react';
import Amounts from '../components/Amounts';
import { stats, inside, money, countLabel } from '../utils/period';
import { PeriodBar } from '../components/Periods';
import { useDiscard } from '../hooks/useDiscard';
import { useState } from 'react';
import { useApp } from '../context/AppContext';
import type { Category } from '../types';
import { DynamicIcon, Plus, Trash2, Edit2, X, Check } from '../utils/icons';

const ICON_OPTIONS = [
  'UtensilsCrossed',
  'Car',
  'ShoppingBag',
  'Receipt',
  'Clapperboard',
  'Heart',
  'GraduationCap',
  'Apple',
  'Home',
  'Wallet',
  'CircleDollarSign',
  'Flame',
  'Target',
  'Tag',
];

const COLOR_OPTIONS = [
  '#F97316',
  '#3B82F6',
  '#EC4899',
  '#8B5CF6',
  '#EF4444',
  '#10B981',
  '#6366F1',
  '#14B8A6',
  '#F59E0B',
  '#6B7280',
  '#D946EF',
  '#0EA5E9',
  '#84CC16',
  '#F43F5E',
];

export default function CategoriesPage() {
  const { categories, addCategory, updateCategory, expenses, hidden, drill, save, session } = useApp();
  const [showForm, setShowForm] = useState(false);
  const [editCat, setEditCat] = useState<Category | null>(null);
  const [name, setName] = useState('');
  const [icon, setIcon] = useState(ICON_OPTIONS[0]);
  const [color, setColor] = useState(COLOR_OPTIONS[0]);

  const { categoryPeriod: p, setCategoryPeriod: change } = useApp();
  const [query, search] = useState('');
  const [order, sort] = useState('total');
  const [target, move] = useState('');
  const totals = stats(
    expenses.filter((e) => inside(p, e.date)),
    (e) => e.categoryId,
  );
  const used = expenses.filter((e) => e.categoryId === editCat?.id).length;
  const list = categories
    .filter((c) => c.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort(
      (a, b) =>
        (order === 'total' ? (totals.get(b.id)?.total ?? 0) - (totals.get(a.id)?.total ?? 0) : 0) ||
        a.name.localeCompare(b.name),
    );
  function openAdd() {
    setEditCat(null);
    setName('');
    setIcon(ICON_OPTIONS[0]);
    setColor(COLOR_OPTIONS[0]);
    setShowForm(true);
  }

  function openEdit(cat: Category) {
    move('');
    setEditCat(cat);
    setName(cat.name);
    setIcon(cat.icon);
    setColor(cat.color);
    setShowForm(true);
  }

  const { onClose, done } = useDiscard(() => setShowForm(false), [name, icon, color], showForm);
  async function handleSave() {
    if (!name.trim()) return;
    if (editCat) {
      if (!(await updateCategory({ ...editCat, name: name.trim(), icon, color }))) return;
    } else {
      if (!(await addCategory({ name: name.trim(), icon, color }))) return;
    }
    done();
  }

  async function remove() {
    if (!editCat || (!target && used)) return;
    const other = categories.find((c) => c.id === target);
    if (
      !(await ask(
        (used ? 'Move ' + countLabel(used) + ' to ' + other?.name + ' and delete ' : 'Delete ') +
          editCat.name +
          '?',
        used ? 'Move and delete' : 'Delete category',
      ))
    )
      return;
    if (
      await save({
        ...session.data,
        categories: categories.filter((c) => c.id !== editCat.id),
        expenses: expenses.map((e) => (e.categoryId === editCat.id ? { ...e, categoryId: target } : e)),
      })
    )
      done();
  }
  return (
    <div className="page studio">
      <header className="mast">
        <h1>Categories</h1>
        <Amounts />
        <button className="btn-secondary" onClick={openAdd}>
          <Plus size={16} /> Add
        </button>
      </header>
      <PeriodBar value={p} change={change} />
      <div className="search-line">
        <Search size={20} />
        <input
          type="search"
          aria-label="Search categories"
          placeholder="Search categories"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </div>
      <div className="row-title">
        <b>{list.length} categories</b>
        <select aria-label="Sort categories" value={order} onChange={(e) => sort(e.target.value)}>
          <option value="total">By spending</option>
          <option value="name">By name</option>
        </select>
      </div>

      {showForm && (
        <div className="modal-overlay" onClick={onClose}>
          <div
            role="dialog"
            aria-label="Category"
            className="modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="modal-header">
              <h2>{editCat ? 'Edit Category' : 'New Category'}</h2>
              <button className="icon-btn" aria-label="Close" onClick={onClose}>
                <X size={20} />
              </button>
            </div>
            <div className="form-group">
              <label>Name</label>
              <input
                type="text"
                aria-label="Category name"
                placeholder="Category name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="form-group">
              <label>Icon</label>
              <div className="icon-picker">
                {ICON_OPTIONS.map((ic) => (
                  <button
                    key={ic}
                    aria-label={ic}
                    aria-pressed={icon === ic}
                    type="button"
                    className={`icon-pick ${icon === ic ? 'selected' : ''}`}
                    onClick={() => setIcon(ic)}
                  >
                    <DynamicIcon name={ic} size={18} />
                  </button>
                ))}
              </div>
            </div>
            <div className="form-group">
              <label>Color</label>
              <div className="color-picker">
                {COLOR_OPTIONS.map((c) => (
                  <button
                    key={c}
                    aria-label={c}
                    aria-pressed={color === c}
                    type="button"
                    className={`color-pick ${color === c ? 'selected' : ''}`}
                    style={{ backgroundColor: c }}
                    onClick={() => setColor(c)}
                  >
                    {color === c && <Check size={14} color="#fff" />}
                  </button>
                ))}
              </div>
            </div>
            <button className="btn-primary" disabled={!name.trim()} onClick={handleSave}>
              {editCat ? 'Update' : 'Add Category'}
            </button>

            {editCat && (
              <div className="panel stack manage">
                <button
                  className="more"
                  disabled={!editCat.hidden && categories.filter((c) => !c.hidden).length === 1}
                  onClick={async () => {
                    if (
                      await updateCategory({
                        ...editCat,
                        name: name.trim() || editCat.name,
                        color,
                        icon,
                        hidden: !editCat.hidden,
                      })
                    )
                      done();
                  }}
                >
                  {editCat.hidden ? 'Show when adding expenses' : 'Hide when adding expenses'}
                </button>
                <details>
                  <summary className="remove">Delete category</summary>
                  {!!used && (
                    <label>
                      Move {countLabel(used)} to
                      <select value={target} onChange={(e) => move(e.target.value)}>
                        <option value="">Choose a category</option>
                        {categories
                          .filter((c) => c.id !== editCat.id)
                          .map((c) => (
                            <option value={c.id} key={c.id}>
                              {c.name}
                            </option>
                          ))}
                      </select>
                    </label>
                  )}
                  <button
                    className="btn-primary destructive"
                    disabled={!!used && !target}
                    onClick={remove}
                  >
                    <Trash2 size={16} /> {used ? 'Move expenses and delete category' : 'Delete category'}
                  </button>
                </details>
              </div>
            )}
          </div>
        </div>
      )}
      {!list.length && <p className="blank">No categories found.</p>}
      {list.map((cat) => {
        const item = totals.get(cat.id);
        return (
          <div className="cat-line" key={cat.id}>
            <button className="record" onClick={() => drill(p, cat.id)}>
              <span className="swatch" style={{ '--tone': cat.color } as React.CSSProperties}>
                <DynamicIcon name={cat.icon} size={20} />
              </span>
              <span className="record-name">
                <b>{cat.name}</b>
                <small>
                  {cat.hidden ? 'Hidden / ' : ''}
                  {countLabel(item?.count ?? 0)}
                </small>
              </span>
              {item && <b>{money(item.total, hidden)}</b>}
              <ChevronRight size={15} />
            </button>
            <button className="tap" aria-label={'Edit ' + cat.name} onClick={() => openEdit(cat)}>
              <Edit2 size={17} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
