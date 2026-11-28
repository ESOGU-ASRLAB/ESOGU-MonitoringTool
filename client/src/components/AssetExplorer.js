import React, { useState } from 'react';
import { ASSET_BY_ID, ASSETS, assetName, categoryLabel, findAssets } from './assetRegistry';

const categories = [...new Set(ASSETS.map(({ kind }) => kind))];

export default function AssetExplorer({ selected, onSelect, onFocus, onClear, onEngineering, language }) {
  const tr = language === 'tr';
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('');
  const groups = findAssets(query, kind, language);
  const asset = ASSET_BY_ID[selected];

  return (
    <section className="asset-explorer" aria-label={tr ? 'Varlık gezgini' : 'Asset explorer'}>
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
        placeholder={tr ? 'Varlık ara' : 'Search assets'} aria-label={tr ? 'Varlık ara' : 'Search assets'} />
      <select value={kind} onChange={(event) => setKind(event.target.value)}
        aria-label={tr ? 'Varlık türü' : 'Asset type'}>
        <option value="">{tr ? 'Tüm türler' : 'All types'}</option>
        {categories.map((type) => <option key={type} value={type}>{categoryLabel(type, language)}</option>)}
      </select>
      {asset && (
        <div className="asset-selection" aria-live="polite">
          <strong>{assetName(asset, language)}</strong>
          <button type="button" onClick={() => onFocus(asset.id)}>{tr ? 'Odakla' : 'Focus'}</button>
          {onEngineering && <button type="button" onClick={() => onEngineering(asset.id)}>{tr ? 'İncele' : 'Inspect'}</button>}
          <button type="button" onClick={onClear}>{tr ? 'Temizle' : 'Clear'}</button>
        </div>
      )}
      {groups.length === 0 && <p>{tr ? 'Eşleşen varlık yok.' : 'No matching assets.'}</p>}
      {groups.map((group) => (
        <section className="asset-group" key={group.id}>
          <h3>{tr ? group.tr : group.label}</h3>
          {group.assets.map((item) => (
            <button type="button" key={item.id} className="asset-row" aria-pressed={selected === item.id}
              aria-label={assetName(item, language)} onClick={() => onSelect(item.id)}>
              <span>{assetName(item, language)}</span>
              <small>{categoryLabel(item.kind, language)}</small>
            </button>
          ))}
        </section>
      ))}
    </section>
  );
}
