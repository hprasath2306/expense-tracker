// Use the browser's modal focus management, with our own title and action labels.
export function ask(title: string, action: string, cancel = 'Cancel'): Promise<boolean> {
  if (document.querySelector('dialog[open]')) return Promise.resolve(false);
  const dialog = document.createElement('dialog');
  dialog.className = 'confirmation';
  dialog.setAttribute('aria-labelledby', 'confirm-question');
  const brand = document.createElement('span');
  brand.textContent = 'SpendWise';
  const heading = document.createElement('h2');
  heading.id = 'confirm-question';
  heading.textContent = title;
  const keep = document.createElement('button');
  keep.textContent = cancel;
  keep.autofocus = true;
  const accept = document.createElement('button');
  accept.textContent = action;
  dialog.append(brand, heading, keep, accept);
  document.body.append(dialog);
  return new Promise((resolve) => {
    function finish(confirmed: boolean) {
      window.removeEventListener('popstate', back);
      window.removeEventListener('pagehide', back);
      dialog.close();
      dialog.remove();
      resolve(confirmed);
    }
    function back() {
      finish(false);
    }
    keep.onclick = back;
    accept.onclick = () => finish(true);
    dialog.oncancel = (e) => {
      e.preventDefault();
      back();
    };
    dialog.onclick = (e) => {
      if (e.target !== dialog) return;
      const box = dialog.getBoundingClientRect();
      if (e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom)
        back();
    };
    window.addEventListener('popstate', back);
    window.addEventListener('pagehide', back);
    dialog.showModal();
  });
}
