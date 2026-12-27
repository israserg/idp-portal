import logo from './logo.png';

export const LogoFull = () => (
  <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
    <img src={logo} alt="" height={36} />
    <span style={{ color: '#fff', fontSize: 21, fontWeight: 700 }}>
      IsraHub
    </span>
  </span>
);
