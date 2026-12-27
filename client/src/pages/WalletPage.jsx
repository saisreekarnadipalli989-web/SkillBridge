import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { AlertBanner, LoadingSpinner } from '../components/Common.jsx';
import { formatDateTime } from '../utils/format.js';

export default function WalletPage() {
  const { user } = useAuth();
  const [wallet, setWallet] = useState(null);
  const [txs, setTxs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([api.getWallet(), api.getWalletTransactions()])
      .then(([w, list]) => {
        if (!active) return;
        setWallet(w);
        setTxs(list);
      })
      .catch((err) => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  if (loading) return <LoadingSpinner label="Loading wallet & ledger..." />;
  if (error) return <div className="container py-4"><AlertBanner message={error} /></div>;
  if (!wallet) return null;

  return (
    <div className="container py-4">
      <div className="mb-4">
        <h2 className="fw-bold mb-1">Time-Credit Wallet &amp; Audit Ledger</h2>
        <p className="text-muted small mb-0">
          Every credit change is written to an append-only <span className="sb-mono">wallet_transactions</span> ledger inside the same InnoDB transaction.
        </p>
      </div>

      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="sb-card h-100">
            <div className="sb-label mb-2">Current balance</div>
            <div className="sb-stat-value" style={{ color: 'var(--sb-teal)' }}>{wallet.balance} <span className="fs-6 text-muted">cr</span></div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="sb-card h-100">
            <div className="sb-label mb-2">SUM(ledger transactions)</div>
            <div className="sb-stat-value">{wallet.ledgerSum} <span className="fs-6 text-muted">cr</span></div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="sb-card h-100">
            <div className="sb-label mb-2">Invariant status</div>
            <div className="mt-1">
              <span className={`sb-pill fs-6 ${wallet.isReconciled ? 'sb-pill-success' : 'sb-pill-danger'}`}>
                {wallet.isReconciled ? 'Reconciled (Exact Match)' : 'Mismatch Detected'}
              </span>
            </div>
            <div className="small text-muted mt-2">{wallet.transactionCount} immutable entries recorded</div>
          </div>
        </div>
      </div>

      <div className="sb-card">
        <h5 className="fw-bold mb-3">Transaction history</h5>
        {txs.length === 0 ? (
          <div className="sb-empty py-3">No wallet transactions recorded yet.</div>
        ) : (
          <div className="table-responsive">
            <table className="table table-hover align-middle sb-table mb-0">
              <thead>
                <tr>
                  <th>Date ({user?.timezone || 'UTC'})</th>
                  <th>Type</th>
                  <th>Description</th>
                  <th>Idempotency Key</th>
                  <th className="text-end">Amount</th>
                  <th className="text-end">Balance After</th>
                </tr>
              </thead>
              <tbody>
                {txs.map((tx) => (
                  <tr key={tx.id}>
                    <td className="small text-nowrap">{formatDateTime(tx.createdAt, user?.timezone || 'UTC')}</td>
                    <td><span className="sb-pill sb-pill-navy">{tx.txType}</span></td>
                    <td className="small">
                      {tx.description}
                      {tx.sessionId && (
                        <> · <Link to={`/sessions/${tx.sessionId}`} className="fw-semibold">Session #{tx.sessionId}</Link></>
                      )}
                    </td>
                    <td className="sb-mono text-muted">{tx.idempotencyKey}</td>
                    <td className={`text-end fw-bold ${tx.amount >= 0 ? 'text-success' : 'text-danger'}`}>
                      {tx.amount >= 0 ? `+${tx.amount}` : tx.amount}
                    </td>
                    <td className="text-end fw-semibold">{tx.balanceAfter}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
