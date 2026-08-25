import { Button, PowerText, StatusBadge, Tag } from '../components/atoms';
import { ConnectorChip, PricingTable } from '../components/molecules';
import { Row, ScreenHeader, Stack } from './primitives';
import { SAMPLE_PRICE_BANDS } from '../components/data';
import { SAMPLE_TARIFF_NOTES } from '../components/tariffs';

export function StationDetailScreen() {
  return (
    <>
      <ScreenHeader title="Riverside Supercharge Hub" subtitle="VoltGrid · 1.2 km" back />
      <Stack gap={12} padding={16}>
        <Row gap={14} align="space-between">
          <StatusBadge status="available" form="count" count={{ free: 4, total: 6 }} />
          <PowerText kw={300} tier={3} />
        </Row>
        <ConnectorChip form="row" type="ccs2" status="available" kw={300} pricePerKwh={0.48} stallId="A1" />
        <ConnectorChip form="row" type="ccs2" status="charging" kw={300} pricePerKwh={0.48} stallId="A2" />
        <ConnectorChip form="row" type="chademo" status="faulted" kw={50} pricePerKwh={0.42} stallId="B1" />
        <PricingTable bands={SAMPLE_PRICE_BANDS} showMember idleFeePerMin={0.4} notes={SAMPLE_TARIFF_NOTES} />
        <Row gap={6} align="start" wrap>
          <Tag tone="neutral">
            Restrooms
          </Tag>
          <Tag tone="neutral">
            Coffee
          </Tag>
          <Tag tone="accent">
            Plug & Charge
          </Tag>
        </Row>
        <Button variant="solid" size="lg">
          Navigate
        </Button>
      </Stack>
    </>
  );
}
