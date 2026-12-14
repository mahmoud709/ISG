import Link from 'next/link';
import Icon from './icons';

export default function Pager({ page, pages, total, pageSize, basePath, params = {} }) {
  if (!total) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);

  const href = (target) => {
    const sp = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && v !== '') sp.set(k, String(v));
    });
    if (target > 1) sp.set('page', String(target));
    const qs = sp.toString();
    return qs ? `${basePath}?${qs}` : basePath;
  };

  const numbers = [];
  const start = Math.max(1, page - 2);
  const end = Math.min(pages, start + 4);
  for (let i = start; i <= end; i += 1) numbers.push(i);

  return (
    <div className="pager">
      <span className="pager-info">
        {from}–{to} of {total} entries
      </span>
      <div className="pager-btns">
        {page > 1 ? (
          <Link className="pager-btn" href={href(page - 1)} aria-label="Previous">
            <Icon name="chevronRight" size={15} />
          </Link>
        ) : (
          <span className="pager-btn disabled"><Icon name="chevronRight" size={15} /></span>
        )}
        {numbers.map((n) =>
          n === page ? (
            <span key={n} className="pager-btn current">{n}</span>
          ) : (
            <Link key={n} className="pager-btn" href={href(n)}>{n}</Link>
          ),
        )}
        {page < pages ? (
          <Link className="pager-btn" href={href(page + 1)} aria-label="Next">
            <Icon name="chevronLeft" size={15} />
          </Link>
        ) : (
          <span className="pager-btn disabled"><Icon name="chevronLeft" size={15} /></span>
        )}
      </div>
    </div>
  );
}
