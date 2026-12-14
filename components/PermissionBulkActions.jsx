'use client';


const PRESETS = [
  { level: 'view', label: 'View only' },
  { level: 'download', label: 'View + download' },
  { level: 'upload', label: 'Upload + download' },
  { level: 'inherit', label: 'Use inherited' },
  { level: 'none', label: 'No access' },
];

export default function PermissionBulkActions() {
  function apply(level, form) {
    form.querySelectorAll('select[name^="perm_"]').forEach((select) => {
      select.value = level;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
  }

  return (
    <div className="permission-tools">
      <div>
        <strong>Quick set for everyone</strong>
        <p>Choose a starting level, then adjust individual employees below if needed.</p>
      </div>
      <div className="permission-presets">
        {PRESETS.map(({ level, label }) => (
          <button key={level} className="btn btn-ghost btn-sm" type="button" onClick={(event) => apply(level, event.currentTarget.closest('form'))}>
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}
