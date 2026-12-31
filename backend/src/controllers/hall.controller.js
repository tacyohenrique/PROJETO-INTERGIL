const Hall = require('../models/hall.model');
const path = require('node:path');
const { removerSeSemReferencia, serializarComImagem } = require('../edicao/auditoria-imagens');
const { validarEntradaHall } = require('../edicao/validacao-hall');
const { descartarUpload, salvarComUpload } = require('../edicao/upload-compensacao');
const pastaUploads = path.join(__dirname, '../../uploads');

exports.getHall = async (req, res) => {
    try {
        const hall = await Hall.find().sort({ ano: -1 });
        res.json(hall);
    } catch (error) {
        res.status(500).json({ message: "Erro ao buscar Hall." });
    }
};

exports.createEntry = async (req, res) => {
    try {
        const validacao = validarEntradaHall(req.body, req.file);
        if (validacao.erro) {
            await descartarUpload(req.file);
            return res.status(400).json({ message: validacao.erro });
        }
        const logo_path = `/arquivos/${req.file.filename}`;
        const novo = await salvarComUpload(req.file, () => Hall.create({ ...validacao.dados, logo_path }));
        res.status(201).json(novo);
    } catch (error) {
        await descartarUpload(req.file).catch(() => {});
        if (error.code === 11000) return res.status(409).json({ message: 'Já existe um campeão cadastrado para esse ano.' });
        if (error.name === 'ValidationError' || error.name === 'CastError') {
            return res.status(400).json({ message: 'Confira o ano, o nome da equipe e os campos opcionais.' });
        }
        console.error('Falha ao salvar campeão no Hall:', error);
        res.status(500).json({ message: 'Não foi possível salvar o campeão agora. Tente novamente.' });
    }
};

exports.deleteEntry = async (req, res) => {
    try {
        const item = await Hall.findById(req.params.id);
        if (!item) return res.status(404).json({ message: "Não encontrado." });

        const removido = await serializarComImagem(async () => {
          const resultado = await Hall.findByIdAndDelete(req.params.id);
          if (!resultado) return false;
          await removerSeSemReferencia(item.logo_path, { diretorio: pastaUploads, dentroDaSecao: true })
            .catch(erro => console.error('Não foi possível limpar a imagem do Hall:', erro.message));
          return true;
        });
        if (!removido) return res.status(404).json({ message: 'Campeão não encontrado.' });
        res.json({ message: 'Deletado com sucesso.' });
    } catch (error) {
        console.error('Falha ao excluir campeão do Hall:', error);
        res.status(500).json({ message: 'Não foi possível excluir o campeão agora. Tente novamente.' });
    }
};
