import { Icon, type IconName } from "./icon.js";

interface IconButtonProps {
  icon: IconName;
  label: string;
  disabled?: boolean;
  focusable?: boolean;
  onClick: () => void;
}

export function IconButton({ icon, label, disabled = false, focusable = true, onClick }: IconButtonProps) {
  // A button in a row must not also select or collapse the row.
  const click = (event: Event) => {
    event.stopPropagation();
    onClick();
  };
  return (
    <button
      class="icon"
      title={label}
      aria-label={label}
      disabled={disabled}
      tabIndex={focusable ? 0 : -1}
      onClick={click}
    >
      <Icon name={icon} />
    </button>
  );
}
