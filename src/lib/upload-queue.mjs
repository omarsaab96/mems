export function createUploadQueue(concurrency = 2) {
  const pending = [];
  let active = 0;

  function pump() {
    while (active < concurrency && pending.length) {
      const { task, resolve, reject } = pending.shift();
      active++;
      Promise.resolve().then(task).then(resolve, reject).finally(() => {
        active--;
        pump();
      });
    }
  }

  return {
    add(task) {
      return new Promise((resolve, reject) => {
        pending.push({ task, resolve, reject });
        pump();
      });
    },
    clear() {
      for (const { reject } of pending.splice(0)) {
        reject(new Error("Upload cancelled"));
      }
    },
  };
}
