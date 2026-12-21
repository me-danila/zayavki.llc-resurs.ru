// Раздел «Материалы» (/gsm/parts) у менеджера — журнал расхода штучных материалов.
// К учёту ГСМ отношения не имеет: у этих записей нет прихода, партий и остатков.

import React from 'react';
import { getSites } from '../../../lib/gsmApi';
import type { Site } from '../../../lib/gsmTypes';
import PartIssuesTable from '../../../components/gsm/PartIssuesTable';
import PageHeading from './PageHeading';

const PartsPage: React.FC = () => {
  const [sites, setSites] = React.useState<Site[]>([]);
  const [failed, setFailed] = React.useState(false);
  React.useEffect(() => {
    void getSites('inventory').then(setSites, () => setFailed(true));
  }, []);

  return (
    <div className="space-y-4">
      <PageHeading
        title="Расход материалов"
        description="Штучные материалы, выданные механиками. Выберите строки и спишите их в 1С; правка, отмена и возврат из 1С — в меню строки. Выгрузка учитывает текущий фильтр."
      />
      {failed && <p role="alert">Не удалось загрузить список участков.</p>}
      <PartIssuesTable sites={sites} />
    </div>
  );
};

export default PartsPage;
