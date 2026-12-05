import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Copy, ExternalLink, Globe } from 'lucide-react';
import { Card } from '../common/Card.jsx';
import { Button } from '../common/Button.jsx';
import { useAuth } from '../../hooks/useAuth.js';
import { useToast } from '../../hooks/useToast.js';
import { getCurrentOrganizationRequest } from '../../services/organization.service.js';

export function CustomerPortalCard({ organization: providedOrg = null, loading: externalLoading = false }) {
  const { user } = useAuth();
  const { addToast } = useToast();
  const [org, setOrg] = useState(providedOrg);
  const [loading, setLoading] = useState(!providedOrg);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    if (providedOrg) {
      setOrg(providedOrg);
      setLoading(false);
      return;
    }

    let active = true;
    setLoading(true);
    setLoadError('');
    getCurrentOrganizationRequest()
      .then((res) => {
        if (!active) return;
        setOrg(res.data?.organization || null);
      })
      .catch((err) => {
        if (!active) return;
        setLoadError(err.message || 'Unable to load organization details.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [providedOrg]);

  const isLoading = externalLoading || loading;
  const orgSlug = typeof org?.slug === 'string' ? org.slug.trim() : '';
  const portalPath = orgSlug ? `/portal/${encodeURIComponent(orgSlug)}` : '';
  const portalUrl = portalPath && typeof window !== 'undefined' ? `${window.location.origin}${portalPath}` : '';

  const handleCopyLink = async () => {
    if (!portalUrl) return;
    try {
      await navigator.clipboard.writeText(portalUrl);
      addToast({
        title: 'Portal link copied',
        message: 'Public Customer Portal URL copied to clipboard.',
        variant: 'success'
      });
    } catch {
      addToast({
        title: 'Copy failed',
        message: `Copy this link manually: ${portalUrl}`,
        variant: 'info'
      });
    }
  };

  return (
    <Card title="Customer Portal" id="customer-portal">
      {isLoading ? (
        <p style={{ margin: 0, color: 'var(--color-text-muted)' }}>Loading customer portal details...</p>
      ) : orgSlug ? (
        <div className="stack-md">
          <p style={{ margin: 0, color: 'var(--color-text-secondary)' }}>
            Share this public intake link with customers to submit quality complaints and track resolution
            status without internal staff login.
          </p>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 12px',
              borderRadius: '8px',
              backgroundColor: 'var(--color-surface-muted, #f8fafc)',
              border: '1px solid var(--color-border)',
              overflowX: 'auto'
            }}
          >
            <Globe size={16} strokeWidth={1.5} />
            <code style={{ fontSize: '13px', wordBreak: 'break-all' }}>{portalUrl}</code>
          </div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px' }}>
            <Button type="button" variant="secondary" onClick={handleCopyLink}>
              <Copy size={15} strokeWidth={1.5} />
              <span>Copy Portal Link</span>
            </Button>
            <a
              href={portalPath}
              target="_blank"
              rel="noopener noreferrer"
              className="btn btn--primary"
              style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', textDecoration: 'none' }}
            >
              <ExternalLink size={15} strokeWidth={1.5} />
              <span>Open Portal</span>
            </a>
          </div>
        </div>
      ) : (
        <div className="stack-md">
          <div className="alert alert--warning" role="status">
            {loadError
              ? `Customer Portal unavailable: ${loadError}`
              : 'No organization slug is configured for this workspace. Configure an organization slug before sharing the public Customer Portal.'}
          </div>
          {user?.role === 'admin' ? (
            <div>
              <Link to="/organization" className="btn btn--secondary" style={{ textDecoration: 'none' }}>
                Configure Organization
              </Link>
            </div>
          ) : (
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--color-text-muted)' }}>
              Contact your organization administrator to configure the organization slug in Organization
              settings.
            </p>
          )}
        </div>
      )}
    </Card>
  );
}
