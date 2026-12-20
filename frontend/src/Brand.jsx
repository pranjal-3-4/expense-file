export function PaperCollage() {
  return (
    <div className="paper-wall" aria-hidden="true">
      <div className="wall-paper clipping clipping-news">
        <div className="paper-kicker">THE DAILY ACCOUNTS · EST. 1924</div>
        <div className="paper-rule" />
        <h2>Travel &amp;<br />money</h2>
        <div className="paper-rule thick" />
        <b>KEEP EVERY RECEIPT</b>
        <div className="news-columns"><i /><i /></div>
        <small>BILLS · NOTES · SMALL CHANGE</small>
      </div>
      <div className="wall-paper clipping clipping-receipt">
        <strong>RECEIPT</strong>
        <small>DATE __________ NO. ______</small>
        <div className="receipt-dash" />
        <div className="receipt-label"><b>ITEM</b><b>AMOUNT</b></div>
        {Array.from({ length: 5 }, (_, index) => <div className="receipt-row" key={index}><span /><span /></div>)}
        <div className="receipt-dash" />
        <div className="receipt-label"><b>TOTAL</b><span /></div>
        <small className="receipt-thanks">THANK YOU</small>
      </div>
      <div className="wall-paper currency-paper">
        <div className="currency-frame"><div className="currency-seal">₹</div></div>
        <b className="currency-value left">500</b><b className="currency-value right">500</b>
        <small>SPECIMEN · CURRENCY COLLAGE</small>
      </div>
      <div className="coin-collage">
        <div className="coin coin-large">₹</div><div className="coin coin-small">₹</div>
        <div className="coin coin-bottom" />
      </div>
    </div>
  );
}

export function Masthead() {
  return (
    <header className="masthead">
      <div className="mast-rule" />
      <div className="mast-kicker">A PERSONAL EXPENSE SPLITTER</div>
      <h1>Expense Splitter</h1>
      <div className="mast-subtitle">People owe you money!</div>
      <div className="mast-rule double" />
    </header>
  );
}

export function PencilIcon() {
  return (
    <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square">
      <path d="m4 16.5-.8 4.3 4.3-.8L20 7.5 16.5 4 4 16.5Z" />
      <path d="m14.8 5.7 3.5 3.5M4.8 16.2l3 3" />
    </svg>
  );
}

export function IconButton({ label, onClick, children, className = "" }) {
  return <button type="button" className={`icon-button ${className}`} aria-label={label} title={label} onClick={onClick}>{children}</button>;
}
