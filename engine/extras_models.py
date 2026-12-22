"""EXTRAS: what the 3D file helpers share (extras_stream.py, extras_more.py): the folder fetched models are kept in,
and the proxy a download goes through. system_proxy() is from zemabinks' Save Garage development fork (GPL-3.0 +
NOTICE), engine/model_download.py. Nothing here downloads anything or reads a save."""
import urllib.parse
import urllib.request
from pathlib import Path


def folder():
    """Downloads/Vice Versa models, or the home folder where there is no Downloads."""
    home = Path.home()
    base = home / 'Downloads' if (home / 'Downloads').is_dir() else home
    return base / 'Vice Versa models'


def system_proxy(url, configured):
    if configured:
        return configured, 'configured'
    proxies = urllib.request.getproxies()
    host = urllib.parse.urlsplit(url).hostname or ''
    if urllib.request.proxy_bypass(host):
        return '', 'none'
    proxy = proxies.get('https')
    return (proxy or '', 'system' if proxy else 'environment' if proxies.get('all') else 'none')
