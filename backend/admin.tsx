import React, { useState, useEffect, useCallback } from 'react';
import ReactDOM from 'react-dom/client';
import { motion, AnimatePresence } from 'framer-motion';
import { Server, PlayCircle, LogIn, LogOut, Loader2, RefreshCw, AlertTriangle } from 'lucide-react';

const API_URL = '/api/admin';

// === API Service ===
const apiService = {
  login: async (password) => {
    const res = await fetch(`${API_URL}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password }),
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Login failed');
    }
    const { token } = await res.json();
    return token;
  },
  getStatus: async (token) => {
    const res = await fetch(`${API_URL}/system/status`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) throw new Error('Failed to fetch status');
    return res.json();
  },
  triggerTasks: async (token) => {
    const res = await fetch(`${API_URL}/system/trigger-tasks`, {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || 'Failed to trigger tasks');
    }
    return res.json();
  },
  triggerRetag: async (token) => {
      const res = await fetch(`${API_URL}/system/trigger-retag`, {
          method: 'POST',
          headers: { 'Authorization': `Bearer ${token}` }
      });
      if (!res.ok) {
          const err = await res.json();
          throw new Error(err.message || 'Failed to trigger re-tag task');
      }
      return res.json();
  }
};

// === Components ===

const LoginView = ({ onLoginSuccess }) => {
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);
    setError('');
    try {
      const token = await apiService.login(password);
      onLoginSuccess(token);
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-900 px-4">
      <motion.div
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md p-8 space-y-8 bg-gray-800 rounded-lg shadow-lg"
      >
        <div>
          <h2 className="text-center text-3xl font-extrabold text-white">AuraBeat Admin</h2>
          <p className="mt-2 text-center text-sm text-gray-400">Backend Control Panel</p>
        </div>
        <form className="mt-8 space-y-6" onSubmit={handleSubmit}>
          <div>
            <label htmlFor="password-input" className="sr-only">Password</label>
            <input
              id="password-input"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className="appearance-none rounded-md relative block w-full px-3 py-2 border border-gray-600 bg-gray-700 text-gray-200 placeholder-gray-400 focus:outline-none focus:ring-blue-500 focus:border-blue-500 focus:z-10 sm:text-sm"
              placeholder="Administrator Password"
            />
          </div>
          {error && <p className="text-sm text-red-400">{error}</p>}
          <div>
            <button
              type="submit"
              disabled={isLoading}
              className="group relative w-full flex justify-center py-2 px-4 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50"
            >
              <span className="absolute left-0 inset-y-0 flex items-center pl-3">
                {isLoading ? <Loader2 className="h-5 w-5 text-blue-400 animate-spin" /> : <LogIn className="h-5 w-5 text-blue-400 group-hover:text-blue-300" />}
              </span>
              {isLoading ? 'Signing in...' : 'Sign In'}
            </button>
          </div>
        </form>
      </motion.div>
    </div>
  );
};

const DashboardView = ({ token, onLogout }) => {
  const [status, setStatus] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [isRetagging, setIsRetagging] = useState(false);
  const [error, setError] = useState('');

  const fetchStatus = useCallback(async () => {
    try {
      const systemStatus = await apiService.getStatus(token);
      setStatus(systemStatus);
    } catch (err) {
      setError('Failed to fetch system status. Session may have expired.');
      // A 401 Unauthorized from the server would mean the token is bad.
      if (err.message.includes('401')) {
          onLogout();
      }
    }
  }, [token, onLogout]);

  useEffect(() => {
    fetchStatus();
    const interval = setInterval(fetchStatus, 3000);
    return () => clearInterval(interval);
  }, [fetchStatus]);

  const handleTriggerSync = async () => {
    setIsLoading(true);
    setError('');
    try {
      await apiService.triggerTasks(token);
      await fetchStatus();
    } catch (err) {
      alert(`Failed to trigger tasks: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTriggerRetag = async () => {
    if(!window.confirm("Are you sure? This will delete all existing AI tags and user feedback, then re-analyze your entire library. This can take a long time.")) {
        return;
    }
    setIsRetagging(true);
    setError('');
    try {
      await apiService.triggerRetag(token);
      await fetchStatus();
    } catch (err) {
      alert(`Failed to trigger re-tag task: ${err.message}`);
    } finally {
      setIsRetagging(false);
    }
  };

  const isTaskRunning = status ? status.status !== 'idle' : false;
  const progressPercentage = status && status.progress.total > 0
    ? (status.progress.current / status.progress.total) * 100
    : 0;
  
  const getStatusText = (status) => {
    if (!status) return 'Loading...';
    switch(status.status) {
        case 'idle': return 'Idle';
        case 'syncing': return 'Syncing with Telegram';
        case 'enhancing_metadata': return 'Enhancing Metadata';
        case 'tagging': return 'Tagging New Songs';
        case 'retagging_all': return 'Performing Full Library Re-Tag';
        default: return status.status.replace(/_/g, ' ');
    }
  };

  return (
    <div className="min-h-screen bg-gray-900 text-gray-100 p-4 sm:p-6 lg:p-8">
      <div className="max-w-4xl mx-auto">
        <header className="flex justify-between items-center mb-8">
          <h1 className="text-3xl font-bold text-white">Admin Dashboard</h1>
          <button
            onClick={onLogout}
            className="flex items-center gap-2 px-4 py-2 text-sm font-medium text-gray-300 bg-gray-700 rounded-md hover:bg-gray-600"
          >
            <LogOut size={16} /> Logout
          </button>
        </header>

        {error && <div className="p-4 mb-4 text-sm text-red-300 bg-red-800/50 rounded-lg">{error}</div>}
        
        <div className="bg-gray-800 p-6 rounded-lg border border-gray-700 shadow-xl">
          <div className="flex items-start gap-4">
            <Server className="mt-1 text-blue-400" size={24} />
            <div className="flex-1">
              <h3 className="text-xl font-semibold text-white">System Status</h3>
              <p className="text-sm text-gray-400 capitalize">
                {getStatusText(status)}
              </p>
              {isTaskRunning && status && (
                <div className="mt-4">
                  <p className="text-xs text-gray-400 mb-1">{status.message}</p>
                  <div className="w-full bg-gray-700 rounded-full h-2.5">
                    <motion.div
                      className="bg-blue-500 h-2.5 rounded-full"
                      initial={{ width: 0 }}
                      animate={{ width: `${progressPercentage}%` }}
                      transition={{ duration: 0.5, ease: 'easeInOut' }}
                    ></motion.div>
                  </div>
                   <p className="text-right text-xs mt-1 text-gray-400">{status.progress.current} / {status.progress.total}</p>
                </div>
              )}
            </div>
          </div>
          <div className="mt-6 space-y-4">
            <motion.button
                onClick={handleTriggerSync}
                disabled={isTaskRunning || isLoading}
                className="w-full flex items-center justify-center gap-2 bg-blue-600 text-white py-2.5 px-4 rounded-lg font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:bg-blue-700"
                whileTap={{ scale: 0.98 }}
            >
                <PlayCircle size={16} />
                Force Sync New Files
            </motion.button>
            <motion.button
                onClick={handleTriggerRetag}
                disabled={isTaskRunning || isRetagging}
                className="w-full flex items-center justify-center gap-2 bg-amber-600 text-white py-2.5 px-4 rounded-lg font-semibold transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed hover:bg-amber-700"
                whileTap={{ scale: 0.98 }}
            >
                <RefreshCw size={16} />
                Force Full Library Re-Tag
            </motion.button>
            <div className="flex items-start gap-2 text-xs text-amber-400/70 p-2 bg-amber-900/30 rounded-md">
                <AlertTriangle size={24} className="flex-shrink-0 mt-0.5" />
                <p>
                    Forcing a full re-tag is a long process that will delete all existing AI tags and user feedback before re-analyzing every song. Use this only to upgrade the entire library to a new AI model or logic.
                </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};


// === Main App Component ===

const AdminApp = () => {
  const [token, setToken] = useState(localStorage.getItem('adminToken'));

  const handleLoginSuccess = (newToken) => {
    localStorage.setItem('adminToken', newToken);
    setToken(newToken);
  };

  const handleLogout = () => {
    localStorage.removeItem('adminToken');
    setToken(null);
  };

  return (
    <AnimatePresence mode="wait">
      {token ? (
        <motion.div key="dashboard" initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}}>
          <DashboardView token={token} onLogout={handleLogout} />
        </motion.div>
      ) : (
        <motion.div key="login" initial={{opacity: 0}} animate={{opacity: 1}} exit={{opacity: 0}}>
          <LoginView onLoginSuccess={handleLoginSuccess} />
        </motion.div>
      )}
    </AnimatePresence>
  );
};

// === Render App ===
const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <AdminApp />
  </React.StrictMode>
);