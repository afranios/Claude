// map.js — seleção de local no mapa (Leaflet/OpenStreetMap) + Street View opcional

export class MapPicker {
  constructor(onPick) {
    this.onPick = onPick;
    this.selected = null;
    this.marker = null;

    // Centro default: São Paulo (rodovias paulistas).
    this.map = L.map('map', { zoomControl: true }).setView([-23.55, -46.63], 11);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '© OpenStreetMap',
    }).addTo(this.map);

    this.map.on('click', (e) => this.pick(e.latlng.lat, e.latlng.lng));

    this._wireSearch();
    this._wireStreetView();
  }

  async pick(lat, lng, label) {
    this.selected = { lat, lng };
    if (this.marker) this.marker.remove();
    this.marker = L.marker([lat, lng]).addTo(this.map);

    document.getElementById('lat-val').textContent = lat.toFixed(5);
    document.getElementById('lng-val').textContent = lng.toFixed(5);
    document.getElementById('go-3d').disabled = false;

    const nameEl = document.getElementById('place-name');
    if (label) {
      nameEl.textContent = label;
    } else {
      nameEl.textContent = 'Identificando local…';
      const place = await this._reverseGeocode(lat, lng);
      nameEl.textContent = place || 'Local sem nome (rodovia/rural)';
      this.selected.label = place;
    }
    this.onPick(this.selected);
  }

  async _reverseGeocode(lat, lng) {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=16`;
      const r = await fetch(url, { headers: { 'Accept-Language': 'pt-BR' } });
      const j = await r.json();
      const a = j.address || {};
      return [a.road, a.suburb || a.town || a.city || a.county, a.state]
        .filter(Boolean).join(', ');
    } catch {
      return null;
    }
  }

  _wireSearch() {
    const input = document.getElementById('search-input');
    const btn = document.getElementById('search-btn');
    const run = async () => {
      const q = input.value.trim();
      if (!q) return;
      btn.textContent = '…';
      try {
        const url = `https://nominatim.openstreetmap.org/search?format=json&limit=1&countrycodes=br&q=${encodeURIComponent(q)}`;
        const r = await fetch(url, { headers: { 'Accept-Language': 'pt-BR' } });
        const j = await r.json();
        if (j.length) {
          const { lat, lon, display_name } = j[0];
          this.map.setView([+lat, +lon], 15);
          this.pick(+lat, +lon, display_name.split(',').slice(0, 3).join(','));
        } else {
          alert('Local não encontrado. Tente outro termo.');
        }
      } catch {
        alert('Falha na busca. Verifique a conexão.');
      }
      btn.textContent = 'Buscar';
    };
    btn.addEventListener('click', run);
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') run(); });
  }

  _wireStreetView() {
    document.getElementById('streetview-btn').addEventListener('click', () => {
      if (!this.selected) { alert('Marque um ponto no mapa primeiro.'); return; }
      const key = document.getElementById('gmaps-key').value.trim();
      const { lat, lng } = this.selected;
      const box = document.getElementById('streetview');
      if (key) {
        box.innerHTML = `<iframe width="100%" height="220" frameborder="0" style="border:0"
          src="https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(key)}&location=${lat},${lng}&heading=0&pitch=0&fov=90"
          allowfullscreen></iframe>`;
      } else {
        // Fallback sem chave: link direto para o Street View do Google.
        box.innerHTML = `<a class="sv-link" target="_blank" rel="noopener"
          href="https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${lat},${lng}">
          Abrir Street View no Google Maps (nova aba) ↗</a>`;
      }
    });
  }
}
