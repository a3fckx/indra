FROM python:3.12-slim@sha256:5b5fe805d367f8f5a359ded6ab2652b7f9a206453ee6ee789c0045ba6ec15016
COPY prototype/service/kernel/requirements.txt /opt/
RUN pip install --disable-pip-version-check --only-binary=:all: --no-cache-dir -r /opt/requirements.txt
ENV HOME=/tmp MPLBACKEND=Agg MPLCONFIGDIR=/tmp/mpl OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 NUMEXPR_MAX_THREADS=1
COPY prototype/service/ncep-annual.f64 prototype/service/ncep.json prototype/service/era5.json prototype/service/nextgems.json prototype/service/dkrz.json prototype/src/desk/coast.json /opt/inputs/
COPY prototype/service/kernel/inputs.sha256 /opt/inputs/
COPY prototype/service/climate/mpi-annual.f64 prototype/service/climate/mpi.json prototype/service/climate/ifs-2023.csv prototype/service/climate/ifs-receipt.json /opt/inputs/
COPY prototype/service/climate/climate_data.py prototype/service/climate/figure_layout.py prototype/service/climate/figure_review.py /opt/
RUN cd /opt/inputs && sha256sum -c inputs.sha256
COPY prototype/service/kernel/worker.py /opt/
WORKDIR /tmp
USER 65534:65534
ENTRYPOINT ["timeout","-k","2s","3600s","python","-I","-B","-u","/opt/worker.py"]
