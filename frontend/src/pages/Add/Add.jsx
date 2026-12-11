import { useState } from 'react';
import { motion } from 'motion/react';
import { useNavigate } from 'react-router-dom';
import { vibrate } from '../../ui/haptics.js';
import { useSwipeUp } from '../../nav/useSwipeUp.jsx';
import { Home } from '../Home/Home.jsx';
import './Add.css';

export function Add({ onSave, preview = false }) {
  const navigate = useNavigate();
  const [type, setType] = useState('Expense');
  const [category, setCategory] = useState('Food');
  const { gestureProps, contentStyle, overlay } = useSwipeUp(
    '/', preview ? null : <Home preview />,
    {
      blockSelector: 'input, textarea, .add-save',
      onCommit: () => {
        if (document.activeElement?.matches('input, textarea')) document.activeElement.blur();
      },
    },
  );

  function save() {
    vibrate(12);
    if (onSave) onSave();
    else navigate('/', { state: { from: 'add' } });
  }

  return (
    <motion.main className="add-page" {...(preview ? {} : gestureProps)}>
      <motion.div className="add-content" style={contentStyle}>
        <div className="add-toggle" role="group" aria-label="Transaction type">
          {['Expense', 'Income'].map((option) => (
            <button
              className={type === option ? 'selected' : ''}
              key={option}
              onClick={() => setType(option)}
              type="button"
            >
              {option}
            </button>
          ))}
        </div>
        <div className="add-amount">₹0<span className="add-cursor" /></div>
        <div className="add-categories" role="group" aria-label="Category">
          {['Food', 'Travel', 'Bills', 'Shopping', 'Other'].map((name) => (
            <button
              className={category === name ? 'selected' : ''}
              key={name}
              onClick={() => setCategory(name)}
              type="button"
            >
              {name}
            </button>
          ))}
        </div>
        <input className="add-note" placeholder="Add a note" aria-label="Add a note" />
        <button className="add-save" onClick={save} type="button">Save</button>
      </motion.div>
      {overlay}
    </motion.main>
  );
}
