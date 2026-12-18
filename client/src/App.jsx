import { useCallback, useEffect, useState } from 'react';
import { api } from './api/client.js';
import Header from './components/Header.jsx';
import Toast from './components/Toast.jsx';
import BucketList from './components/BucketList.jsx';
import BucketModal from './components/BucketModal.jsx';
import BucketInspector from './components/BucketInspector.jsx';
import ReplayLogView from './components/ReplayLogView.jsx';

export default function App() {
  const [activeView, setActiveView] = useState('buckets'); // 'buckets' | 'inspector' | 'replays'
  const [selectedBucket, setSelectedBucket] = useState(null);

  const [health, setHealth] = useState(null);
  const [buckets, setBuckets] = useState([]);
  const [meta, setMeta] = useState({
    totalBuckets: 0,
    totalEvents: 0,
    totalReplays: 0,
    failedReplays: 0,
  });
  const [loadingBuckets, setLoadingBuckets] = useState(true);
  const [bucketsError, setBucketsError] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [editingBucket, setEditingBucket] = useState(null);
  const [toasts, setToasts] = useState([]);

  const notify = useCallback((message, type = 'success') => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3600);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const checkHealth = useCallback(async () => {
    try {
      const res = await api.getHealth();
      setHealth(res.data);
    } catch {
      setHealth({ status: 'offline', database: 'disconnected' });
    }
  }, []);

  const loadBuckets = useCallback(async () => {
    setLoadingBuckets(true);
    setBucketsError('');
    try {
      const res = await api.listBuckets();
      setBuckets(res.data);
      setMeta(res.meta || { totalBuckets: res.data.length, totalEvents: 0, totalReplays: 0, failedReplays: 0 });
    } catch (err) {
      setBucketsError(err.message || 'Unable to load buckets.');
    } finally {
      setLoadingBuckets(false);
    }
  }, []);

  useEffect(() => {
    checkHealth();
    loadBuckets();
  }, [checkHealth, loadBuckets]);

  const handleNavigate = (view) => {
    if (view === 'buckets') {
      setSelectedBucket(null);
      loadBuckets();
    }
    setActiveView(view);
  };

  const handleCopyText = async (text, label = 'Webhook URL copied to clipboard!') => {
    try {
      await navigator.clipboard.writeText(text);
      notify(label, 'success');
    } catch {
      notify('Could not copy automatically — please copy manually.', 'error');
    }
  };

  const handleSaveBucket = async (payload) => {
    if (editingBucket) {
      const res = await api.updateBucket(editingBucket._id, payload);
      notify('Bucket updated.', 'success');
      if (selectedBucket?._id === editingBucket._id) {
        setSelectedBucket((prev) => ({ ...prev, ...res.data }));
      }
    } else {
      await api.createBucket(payload);
      notify('Webhook bucket created.', 'success');
    }
    setModalOpen(false);
    setEditingBucket(null);
    await loadBuckets();
  };

  const handleToggleActive = async (bucket) => {
    try {
      await api.updateBucket(bucket._id, { isActive: !bucket.isActive });
      notify(
        bucket.isActive ? 'Bucket paused — incoming events will return 409.' : 'Bucket resumed.',
        'success'
      );
      await loadBuckets();
    } catch (err) {
      notify(err.message || 'Failed to update bucket status.', 'error');
    }
  };

  const handleDeleteBucket = async (bucket) => {
    const confirmed = window.confirm(
      `Delete "${bucket.name}" and all captured events/replays inside it?`
    );
    if (!confirmed) return;

    try {
      await api.deleteBucket(bucket._id);
      notify('Bucket deleted.', 'success');
      if (selectedBucket?._id === bucket._id) {
        setSelectedBucket(null);
        setActiveView('buckets');
      }
      await loadBuckets();
    } catch (err) {
      notify(err.message || 'Failed to delete bucket.', 'error');
    }
  };

  const handleOpenBucket = (bucket) => {
    setSelectedBucket(bucket);
    setActiveView('inspector');
  };

  return (
    <div className="app-shell">
      <Header activeView={activeView} onNavigate={handleNavigate} health={health} />

      <main className="main-container">
        {activeView === 'buckets' && (
          <BucketList
            buckets={buckets}
            meta={meta}
            loading={loadingBuckets}
            error={bucketsError}
            onRetry={() => {
              checkHealth();
              loadBuckets();
            }}
            onCreateClick={() => {
              setEditingBucket(null);
              setModalOpen(true);
            }}
            onEditClick={(bucket) => {
              setEditingBucket(bucket);
              setModalOpen(true);
            }}
            onToggleActive={handleToggleActive}
            onDeleteBucket={handleDeleteBucket}
            onOpenBucket={handleOpenBucket}
            onCopyUrl={handleCopyText}
          />
        )}

        {activeView === 'inspector' && selectedBucket && (
          <BucketInspector
            bucket={selectedBucket}
            onBack={() => handleNavigate('buckets')}
            onCopyUrl={handleCopyText}
            onNotify={notify}
          />
        )}

        {activeView === 'replays' && <ReplayLogView />}
      </main>

      <footer className="footer">
        HookTrace — Built with MongoDB, Express.js, React.js, and Node.js
      </footer>

      {modalOpen && (
        <BucketModal
          initialBucket={editingBucket}
          onClose={() => {
            setModalOpen(false);
            setEditingBucket(null);
          }}
          onSave={handleSaveBucket}
        />
      )}

      <Toast toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}
