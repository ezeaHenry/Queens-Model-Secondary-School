import React from 'react';
import { Link } from 'react-router-dom';

export function Brand({ light = false }) {
 return <Link to="/" className={`brand ${light ? 'brand-light' : ''}`} aria-label="Queens Model School home"><span className="brand-mark"><span>Q</span><i /></span><span className="brand-name">QUEENS<span>MODEL SCHOOL</span></span></Link>;
}
