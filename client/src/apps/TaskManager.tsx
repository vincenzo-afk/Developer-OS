import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { useDesktop } from "@/desktop/context";
import { elapsed, human, memory } from "@/lib/shellSystem";

export default function TaskManager() {
  const { processes, closeWindow } = useDesktop();
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  const heap = memory();
  return (
    <div className="tasks-app">
      <div className="tasks-list">
        <table>
          <thead>
            <tr>
              <th>PID</th>
              <th>Command</th>
              <th>User</th>
              <th>Running for</th>
              <th>
                <span className="sr-only">Action</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {processes.map(item => (
              <tr key={item.pid}>
                <td>{item.pid}</td>
                <td>{item.command}</td>
                <td>{item.user}</td>
                <td>{elapsed(now - item.since)}</td>
                <td>
                  {item.windowId && (
                    <button
                      aria-label={`End ${item.command}, process ${item.pid}`}
                      title="End process"
                      onClick={() => closeWindow(item.windowId!, true)}
                    >
                      <X size={14} />
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <footer className="statusbar">
        <span>{processes.length} processes</span>
        <span>
          {heap
            ? `Page memory ${human(heap.used)} of ${human(heap.total)}`
            : "This browser does not report memory"}
        </span>
      </footer>
    </div>
  );
}
